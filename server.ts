import express from 'express';
import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  buildCategoriesSheetRows,
  buildDepartmentsSheetRows,
  buildOrdersSheetRows,
  buildProductsSheetRows,
  buildStoreSettingsSheetRows,
  buildSubcategoriesSheetRows,
  parseCategoriesSheetRows,
  parseCsvTable,
  parseDepartmentsSheetRows,
  parseProductsSheetRows,
  parseSubcategoriesSheetRows,
  SHEET_BACKEND_TABS,
} from './src/utils/sheetWorkbook.ts';
import type { CatalogCategory, CatalogDepartment, Order, StoreBranding } from './src/types.ts';
import { buildPwaManifest } from './src/utils/pwaManifest.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const DEMO_SHEET_CSV = `sku,name,department,category,subcategory,variants,basePrice,oldPrice,badge,stock,available,origin,nutritionNote,imageUrl,description
GF-PRD-104,Organic Hass Avocados,Fresh & Daily Staples,Fruits & Vegetables,Fresh Fruits,"500g | 1 kg | 2 kg",QAR 22.00,QAR 26.00,-15%,140,TRUE,Al Khor Organic Farm,"100% Organic • Cold-Chain",/src/assets/images/banner_organic_produce_1795867572679.jpg,"Hand-picked Organic Hass Avocados, rich in creamy flavor and synced with live inventory."
GF-DAI-209,Pasture-Raised Farm Eggs,Fresh & Daily Staples,Dairy & Eggs,Free-Range Eggs,"Pack of 6 | Pack of 12",QAR 13.50,QAR 16.00,-15%,95,TRUE,Doha Local Farms,"Grade A • Free-Range",/src/assets/images/banner_weekend_dairy_1795867573216.jpg,"Golden-yolk eggs sourced daily from free-roaming hens raised on open green pastures."
GF-BAK-088,Artisan Sourdough Loaf,Fresh & Daily Staples,Bakery,Sourdough,"500g | 900g",QAR 18.50,,,28,TRUE,In-Store Bakery,"Baked Today • Stoneground",/src/assets/images/landing_hero_storefront_1795867571903.jpg,"Slow-fermented 36-hour stoneground sourdough baked every morning for a blistered crust."
GF-MIL-101,Whole Organic Pasture Milk,Fresh & Daily Staples,Milk,Full Cream,"1 Gallon | 3.78L",QAR 24.00,QAR 28.00,-14%,42,TRUE,Baladna & Local Farms,"Full Cream • Chilled 4°C",/src/assets/images/banner_weekend_dairy_1795867573216.jpg,"Fresh farm-chilled whole organic pasture milk delivered daily."`;

function isValidSpreadsheetId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{5,128}$/.test(id.trim());
}

function isSafeSheetFetchUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function normalizeGoogleSheetCsvUrl(inputUrl: string): { isDemo: boolean; csvUrl: string } {
  const trimmed = inputUrl.trim();
  if (
    trimmed.includes('1GrocerFlowCatalogAutoSyncDemoSheet2026') ||
    trimmed.endsWith('/api/google-sheet-demo.csv')
  ) {
    return { isDemo: true, csvUrl: '/api/google-sheet-demo.csv' };
  }

  if (trimmed.includes('output=csv') || trimmed.includes('format=csv')) {
    return { isDemo: false, csvUrl: trimmed };
  }

  const sheetMatch = trimmed.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (sheetMatch?.[1]) {
    const sheetId = sheetMatch[1];
    const gidMatch = trimmed.match(/[?#&]gid=([0-9]+)/);
    const gid = gidMatch?.[1] || '0';
    return {
      isDemo: false,
      csvUrl: `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`,
    };
  }

  return { isDemo: false, csvUrl: trimmed };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const normalizeHost = (value?: string) =>
    String(value || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .split('/')[0]
      .split('?')[0]
      .split('#')[0]
      .split(':')[0]
      .replace(/\.+$/, '');

  const withTimeout = async <T>(promise: Promise<T>, fallback: T): Promise<T> => {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<T>((resolve) => {
          timer = setTimeout(() => resolve(fallback), 3500);
        }),
      ]);
    } catch {
      return fallback;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const resolveEdgeTarget = async (req: express.Request, rawTarget?: string) => {
    const forwardedHostHeader = req.headers['x-forwarded-host'];
    const forwardedHost = Array.isArray(forwardedHostHeader)
      ? forwardedHostHeader[0]
      : forwardedHostHeader;
    const requestHost = normalizeHost(forwardedHost || req.headers.host);
    const isLocalRequestHost =
      !requestHost || requestHost === 'localhost' || requestHost === '127.0.0.1';
    const configuredTarget = normalizeHost(rawTarget);
    const isPlaceholderTarget =
      !configuredTarget || configuredTarget === 'cname.grocerflow.app';

    const effectiveHost =
      !isPlaceholderTarget
        ? configuredTarget
        : !isLocalRequestHost
          ? requestHost
          : 'cname.grocerflow.app';

    const lookupHosts = Array.from(
      new Set(
        [effectiveHost, !isLocalRequestHost ? requestHost : ''].filter(
          (h) => Boolean(h) && h !== 'cname.grocerflow.app' && h !== 'localhost' && h !== '127.0.0.1',
        ),
      ),
    );

    const resolvedIpLists = await Promise.all(
      lookupHosts.map((host) => withTimeout(dns.resolve4(host), [] as string[])),
    );
    const edgeIps = Array.from(new Set(resolvedIpLists.flat()));

    return {
      requestHost: isLocalRequestHost ? '' : requestHost,
      effectiveHost,
      edgeIps,
    };
  };

  // Edge DNS target info for registrar A / CNAME setup
  app.get('/api/domains/edge-info', async (req, res) => {
    const rawTarget = typeof req.query.cnameTarget === 'string' ? req.query.cnameTarget : undefined;
    const edge = await resolveEdgeTarget(req, rawTarget);
    res.json({
      edgeHost: edge.effectiveHost,
      edgeIps: edge.edgeIps,
      requestHost: edge.requestHost,
    });
  });

  // Custom Domain DNS Verification & Auto-Connect endpoint
  app.post('/api/domains/verify', async (req, res) => {
    const {
      domain: rawDomain,
      cnameTarget: rawTarget,
      txtToken,
    } = req.body as {
      domain?: string;
      cnameTarget?: string;
      txtToken?: string;
    };

    const domain = normalizeHost(rawDomain);
    if (!domain || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
      res.status(400).json({
        error: 'Please enter a valid domain name (for example, shop.yourstore.com or yourstore.com).',
      });
      return;
    }

    const edge = await resolveEdgeTarget(req, rawTarget);
    const configuredTarget = normalizeHost(rawTarget);
    const parts = domain.split('.');
    const parentDomain = parts.length > 2 ? parts.slice(1).join('.') : domain;

    const [
      cnames,
      aRecords,
      aaaaRecords,
      rootTxt,
      verifyTxt,
      parentVerifyTxt,
      wwwCnames,
      wwwARecords,
    ] = await Promise.all([
      withTimeout(dns.resolveCname(domain), [] as string[]),
      withTimeout(dns.resolve4(domain), [] as string[]),
      withTimeout(dns.resolve6(domain), [] as string[]),
      withTimeout(dns.resolveTxt(domain), [] as string[][]),
      withTimeout(dns.resolveTxt(`_grocerflow-verify.${domain}`), [] as string[][]),
      parentDomain !== domain
        ? withTimeout(dns.resolveTxt(`_grocerflow-verify.${parentDomain}`), [] as string[][])
        : Promise.resolve([] as string[][]),
      !domain.startsWith('www.')
        ? withTimeout(dns.resolveCname(`www.${domain}`), [] as string[])
        : Promise.resolve([] as string[]),
      !domain.startsWith('www.')
        ? withTimeout(dns.resolve4(`www.${domain}`), [] as string[])
        : Promise.resolve([] as string[]),
    ]);

    const normalizedCnames = cnames.map((c) => normalizeHost(c));
    const normalizedWwwCnames = wwwCnames.map((c) => normalizeHost(c));
    const flatTxt = [...rootTxt, ...verifyTxt, ...parentVerifyTxt].map((chunks) =>
      chunks.join('').trim(),
    );

    const validTargets = new Set(
      [edge.effectiveHost, edge.requestHost, configuredTarget].filter(Boolean),
    );

    const cnameMatched =
      normalizedCnames.some((c) => validTargets.has(c)) ||
      normalizedWwwCnames.some((c) => validTargets.has(c));
    const txtMatched = Boolean(txtToken && flatTxt.some((entry) => entry.includes(txtToken)));
    const ipMatched =
      edge.edgeIps.length > 0 &&
      (aRecords.some((ip) => edge.edgeIps.includes(ip)) ||
        wwwARecords.some((ip) => edge.edgeIps.includes(ip)));

    const isConnected = cnameMatched || txtMatched || ipMatched;

    let message: string;
    if (isConnected) {
      message = `DNS verified and SSL routing is active for ${domain}.`;
    } else if (aRecords.length > 0 && edge.edgeIps.length > 0 && !ipMatched) {
      message = `Existing A record found for ${domain} (${aRecords.join(', ')}). Update @ A record to ${edge.edgeIps[0]} or add the _grocerflow-verify TXT record at your registrar, then click Re-Check DNS.`;
    } else if (aRecords.length > 0 && edge.edgeIps.length === 0) {
      message = `Detected A record (${aRecords.join(', ')}) on ${domain}. Add the _grocerflow-verify TXT record at your DNS registrar to verify ownership, then click Re-Check DNS.`;
    } else if (normalizedCnames.length > 0 && !cnameMatched) {
      message = `Found CNAME (${normalizedCnames.join(', ')}) on ${domain}, which does not point to ${edge.effectiveHost} yet. Update the CNAME Content to ${edge.effectiveHost} or add the _grocerflow-verify TXT record.`;
    } else {
      message = `${domain} is bound to your store. Add the DNS records below at your registrar and click Re-Check DNS.`;
    }

    res.json({
      domain,
      targetHost: edge.effectiveHost,
      edgeIps: edge.edgeIps,
      status: isConnected ? 'CONNECTED' : 'PENDING_DNS',
      verifiedAt: isConnected ? new Date().toISOString() : null,
      dnsRecords: {
        cnames: normalizedCnames,
        aRecords: [...aRecords, ...aaaaRecords],
        txtRecords: flatTxt,
      },
      message,
    });
  });

  // Downloadable & live-syncable Google Sheet CSV template
  app.get('/api/google-sheet-demo.csv', (_req, res) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="grocerflow-google-sheet-template.csv"');
    res.send(DEMO_SHEET_CSV);
  });

  // Google Sheets Catalog & Product Images Auto-Sync endpoint (CSV / public sheet link)
  app.post('/api/sync-google-sheet', async (req, res) => {
    const { sheetUrl, currencyCode = 'QAR' } = req.body as {
      sheetUrl?: string;
      currencyCode?: string;
    };
    if (!sheetUrl || !sheetUrl.trim()) {
      res.status(400).json({ error: 'Please paste a Google Sheet link or CSV export URL.' });
      return;
    }

    const { isDemo, csvUrl } = normalizeGoogleSheetCsvUrl(sheetUrl);

    try {
      let csvText = DEMO_SHEET_CSV;
      if (!isDemo) {
        if (!isSafeSheetFetchUrl(csvUrl)) {
          res.status(400).json({ error: 'Please enter a valid public https:// Google Sheet URL.' });
          return;
        }
        const response = await fetch(csvUrl, {
          headers: {
            Accept: 'text/csv,text/plain,*/*',
            'User-Agent': 'GrocerFlow-SheetSync/1.0',
          },
        });
        if (!response.ok) {
          res.status(502).json({
            error: `Could not fetch Google Sheet (HTTP ${response.status}). Make sure your Google Sheet sharing is set to "Anyone with the link can view" or "Published to the web (CSV)", OR click "Sign in with Google" above to sync private Google Sheets.`,
          });
          return;
        }
        csvText = await response.text();
        if (csvText.trim().startsWith('<!DOCTYPE html') || csvText.trim().startsWith('<html')) {
          res.status(400).json({
            error:
              'Google Sheet returned a sign-in page instead of CSV data. Either click "Sign in with Google" above to sync private sheets, or set Google Sheet Share → "Anyone with the link → Viewer".',
          });
          return;
        }
      }

      const parsedProducts = parseProductsSheetRows(
        parseCsvTable(csvText),
        currencyCode,
        'Google Sheets CSV',
      );
      if (parsedProducts.length === 0) {
        res.status(400).json({
          error:
            'No valid product rows found. Ensure row 1 has headers (sku, name, category, basePrice, oldPrice, stock, imageUrl, description).',
        });
        return;
      }

      res.json({
        products: parsedProducts,
        normalizedCsvUrl: csvUrl,
        syncedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach Google Sheet URL.';
      res.status(500).json({ error: message });
    }
  });

  // Built-In AI Writer endpoint powered by Gemini
  app.post('/api/ai-writer', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate live AI product copy.',
      });
      return;
    }

    const { productName, category, variants, language, creativity } = req.body as {
      productName?: string;
      category?: string;
      variants?: string[];
      language?: string;
      creativity?: string;
    };

    if (!productName || !productName.trim()) {
      res.status(400).json({ error: 'Product name is required.' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const variantText = Array.isArray(variants) && variants.length > 0 ? variants.join(', ') : 'standard packs';
      const toneGuide =
        creativity === 'High'
          ? 'Use evocative, appetizing sensory language suitable for a boutique organic grocer.'
          : 'Use crisp, trustworthy, conversion-focused grocery catalog copy.';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Write a concise 1-2 sentence grocery storefront product description in ${language || 'English'} for "${productName.trim()}" in the "${category || 'Grocery'}" category, mentioning available sizes (${variantText}). Return only the plain description text with no quotes or markdown.`,
        config: {
          systemInstruction: `You are a concise, multilingual e-commerce copywriter for a white-label grocery storefront. ${toneGuide} Keep output under 45 words.`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const text = (response.text ?? '').trim();
      if (!text) {
        res.status(502).json({ error: 'The model returned an empty response. Please try again.' });
        return;
      }

      res.json({ copy: text });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate product copy.';
      res.status(500).json({ error: message });
    }
  });

  // 1. Multi-Turn Gemini Chatbot endpoint (gemini-4-carbon, gemini-4-neon, gemini-4-hydrogen, gemini-3.1-flash-lite)
  app.post('/api/gemini/chat', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Please check or select your API key in Settings > Secrets.',
      });
      return;
    }

    const {
      message,
      history,
      model,
      systemInstruction,
    } = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'model'; text: string }>;
      model?: string;
      systemInstruction?: string;
    };

    if (!message || !message.trim()) {
      res.status(400).json({ error: 'Chat message is required.' });
      return;
    }

    const allowedChatModels = new Set([
      'gemini-4-carbon',
      'gemini-4-neon',
      'gemini-4-hydrogen',
      'gemini-3.1-flash-lite',
    ]);
    const selectedModel =
      model && allowedChatModels.has(model) ? model : 'gemini-4-hydrogen';

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const formattedHistory = Array.isArray(history)
        ? history
            .filter((turn) => turn && (turn.role === 'user' || turn.role === 'model') && turn.text)
            .map((turn) => ({
              role: turn.role,
              parts: [{ text: turn.text }],
            }))
        : [];

      const chat = ai.chats.create({
        model: selectedModel,
        history: formattedHistory,
        config: {
          systemInstruction:
            systemInstruction?.trim() ||
            'You are the GrocerFlow AI Assistant helping customers and merchants with fresh groceries, recipes, catalog merchandising, and delivery in Doha, Qatar.',
        },
      });

      const response = await chat.sendMessage({
        message: message.trim(),
      });

      const replyText = (response.text ?? '').trim();
      if (!replyText) {
        res.status(502).json({ error: 'The model returned an empty reply. Please try again.' });
        return;
      }

      res.json({
        reply: replyText,
        model: selectedModel,
      });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Failed to process chat message.';
      res.status(500).json({ error: errMsg });
    }
  });

  // 2. Google Maps Grounding endpoint powered by gemini-4-hydrogen with googleMaps tool
  app.post('/api/gemini/maps-grounding', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Please check or select your API key in Settings > Secrets.',
      });
      return;
    }

    const { query, latitude, longitude } = req.body as {
      query?: string;
      latitude?: number;
      longitude?: number;
    };

    if (!query || !query.trim()) {
      res.status(400).json({ error: 'Location or place query is required.' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const hasCoords =
        typeof latitude === 'number' &&
        !Number.isNaN(latitude) &&
        typeof longitude === 'number' &&
        !Number.isNaN(longitude);

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: query.trim(),
        config: {
          tools: [{ googleMaps: {} }],
          ...(hasCoords
            ? {
                toolConfig: {
                  retrievalConfig: {
                    latLng: {
                      latitude: Number(latitude),
                      longitude: Number(longitude),
                    },
                  },
                },
              }
            : {}),
        },
      });

      const answerText = (response.text ?? '').trim();
      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];

      const places: Array<{
        title: string;
        uri: string;
        placeId?: string;
        reviewSnippets: Array<{ text: string; uri?: string; author?: string }>;
      }> = [];

      for (const chunk of rawChunks) {
        const mapsChunk = (chunk as {
          maps?: {
            uri?: string;
            title?: string;
            placeId?: string;
            placeAnswerSources?: {
              reviewSnippets?: Array<{
                reviewText?: string;
                text?: string;
                snippet?: string;
                googleMapsUri?: string;
                uri?: string;
                authorAttribution?: { displayName?: string };
              }>;
            };
          };
        }).maps;

        if (mapsChunk && (mapsChunk.uri || mapsChunk.title)) {
          const snippetsRaw = mapsChunk.placeAnswerSources?.reviewSnippets ?? [];
          const reviewSnippets = snippetsRaw
            .map((s) => ({
              text: s.reviewText || s.text || s.snippet || '',
              uri: s.googleMapsUri || s.uri || mapsChunk.uri,
              author: s.authorAttribution?.displayName,
            }))
            .filter((s) => Boolean(s.text));

          places.push({
            title: mapsChunk.title || 'Google Maps Place',
            uri: mapsChunk.uri || 'https://www.google.com/maps',
            placeId: mapsChunk.placeId,
            reviewSnippets,
          });
        }
      }

      res.json({
        answer: answerText || 'Grounded place results retrieved from Google Maps.',
        places,
      });
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error ? err.message : 'Failed to query Google Maps Grounding.';
      res.status(500).json({ error: errMsg });
    }
  });

  // 3. Create & Edit Images endpoint powered by gemini-nano-banana-2.1
  app.post('/api/gemini/image-studio', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Please select a billing-enabled API key in Settings > Secrets to use gemini-nano-banana-2.1.',
      });
      return;
    }

    const {
      prompt,
      sourceImageBase64,
      sourceImageMimeType,
      aspectRatio,
      imageSize,
    } = req.body as {
      prompt?: string;
      sourceImageBase64?: string;
      sourceImageMimeType?: string;
      aspectRatio?: string;
      imageSize?: string;
    };

    if (!prompt || !prompt.trim()) {
      res.status(400).json({ error: 'Please enter a text prompt to create or edit an image.' });
      return;
    }

    const validAspectRatios = new Set([
      '1:1',
      '3:4',
      '4:3',
      '9:16',
      '16:9',
      '1:4',
      '1:8',
      '4:1',
      '8:1',
    ]);
    const validImageSizes = new Set(['1K', '2K', '4K']);

    const resolvedAspectRatio =
      aspectRatio && validAspectRatios.has(aspectRatio) ? aspectRatio : '1:1';
    const resolvedImageSize =
      imageSize && validImageSizes.has(imageSize) ? imageSize : '1K';

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const parts: Array<
        | { text: string }
        | { inlineData: { data: string; mimeType: string } }
      > = [];

      if (sourceImageBase64 && sourceImageBase64.trim()) {
        const cleanBase64 = sourceImageBase64.includes(';base64,')
          ? sourceImageBase64.split(';base64,')[1]
          : sourceImageBase64.trim();
        parts.push({
          inlineData: {
            data: cleanBase64,
            mimeType: sourceImageMimeType || 'image/png',
          },
        });
      }

      parts.push({
        text: prompt.trim(),
      });

      const response = await ai.models.generateContent({
        model: 'gemini-nano-banana-2.1',
        contents: {
          parts,
        },
        config: {
          imageConfig: {
            aspectRatio: resolvedAspectRatio,
            imageSize: resolvedImageSize,
          },
        },
      });

      let imageUrl: string | null = null;
      const textNotes: string[] = [];

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          imageUrl = `data:${mime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          textNotes.push(part.text);
        }
      }

      if (!imageUrl) {
        res.status(502).json({
          error:
            textNotes.join(' ').trim() ||
            'No image was returned by gemini-nano-banana-2.1. Please try refining your prompt.',
        });
        return;
      }

      res.json({
        imageUrl,
        text: textNotes.join('\n').trim(),
        model: 'gemini-nano-banana-2.1',
        aspectRatio: resolvedAspectRatio,
        imageSize: resolvedImageSize,
      });
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error
          ? err.message
          : 'Failed to create or edit image with gemini-nano-banana-2.1.';
      res.status(500).json({ error: errMsg });
    }
  });

  // ============================================================================
  // Full Backend Google Sheets API (Create Store Sheet, Push Store Data, Pull Data)
  // ============================================================================

  // Helper to verify Authorization: Bearer <token>
  const extractBearerToken = (authHeader?: string): string | null => {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice('Bearer '.length).trim();
    return token || null;
  };

  // 1. Create a new 6-tab Google Sheet for the store and populate Departments, Categories, Subcategories, Products, Orders & Settings
  app.post('/api/google-sheets/create', async (req, res) => {
    const accessToken = extractBearerToken(req.headers.authorization);
    if (!accessToken) {
      res.status(401).json({
        error: 'Unauthorized: Please sign in with Google to create a Google Sheet in your account.',
      });
      return;
    }

    const {
      storeName,
      departments = [],
      categories = [],
      products = [],
      orders = [],
      branding = {},
    } = req.body as {
      storeName?: string;
      departments?: CatalogDepartment[];
      categories?: CatalogCategory[];
      products?: Array<{
        sku: string;
        name: string;
        department?: string;
        category: string;
        subcategory?: string;
        variants: string[];
        basePrice: string;
        oldPrice?: string;
        badge?: string;
        stock: number;
        available?: boolean;
        origin?: string;
        nutritionNote?: string;
        imageUrl?: string;
        description: string;
      }>;
      orders?: Order[];
      branding?: Partial<StoreBranding>;
    };

    const sheetTitle = `${(storeName || branding.storeName || 'Daily Essentials').trim()} — GrocerFlow Store Backend`;

    try {
      const createResp = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          properties: {
            title: sheetTitle,
          },
          sheets: SHEET_BACKEND_TABS.map((title) => ({
            properties: {
              title,
              gridProperties: { frozenRowCount: 1 },
            },
          })),
        }),
      });

      const createdData = (await createResp.json()) as {
        spreadsheetId?: string;
        spreadsheetUrl?: string;
        error?: { message?: string };
      };

      if (!createResp.ok || !createdData.spreadsheetId) {
        res.status(createResp.status || 502).json({
          error:
            createdData.error?.message ||
            'Google Sheets API failed to create spreadsheet. Please re-authenticate with Google.',
        });
        return;
      }

      const spreadsheetId = createdData.spreadsheetId;

      const productRows = buildProductsSheetRows(products, categories);
      const departmentRows = buildDepartmentsSheetRows(departments, categories);
      const categoryRows = buildCategoriesSheetRows(categories);
      const subcategoryRows = buildSubcategoriesSheetRows(categories, products);
      const orderRows = buildOrdersSheetRows(orders);
      const settingsRows = buildStoreSettingsSheetRows({
        ...branding,
        storeName: storeName || branding.storeName,
      });

      const batchResp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            valueInputOption: 'RAW',
            data: [
              { range: 'Products_Catalog!A1', values: productRows },
              { range: 'Departments_List!A1', values: departmentRows },
              { range: 'Categories_Hierarchy!A1', values: categoryRows },
              { range: 'Subcategories_List!A1', values: subcategoryRows },
              { range: 'Orders_Ledger!A1', values: orderRows },
              { range: 'Store_Settings!A1', values: settingsRows },
            ],
          }),
        },
      );

      if (!batchResp.ok) {
        const batchErr = (await batchResp.json()) as { error?: { message?: string } };
        res.status(batchResp.status).json({
          error:
            batchErr.error?.message ||
            'Created spreadsheet, but failed to write initial store rows.',
        });
        return;
      }

      const spreadsheetUrl =
        createdData.spreadsheetUrl ||
        `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit#gid=0`;

      res.json({
        spreadsheetId,
        spreadsheetUrl,
        title: sheetTitle,
        tabs: [...SHEET_BACKEND_TABS],
        counts: {
          departments: departments.length,
          categories: categories.length,
          subcategories: Math.max(0, subcategoryRows.length - 1),
          products: products.length,
          orders: orders.length,
        },
        syncedAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unexpected error creating Google Sheet.';
      res.status(500).json({ error: msg });
    }
  });

  // 2. Push/Update Departments, Categories, Subcategories, Products, Orders & Settings to a linked Google Sheet
  app.post('/api/google-sheets/push', async (req, res) => {
    const accessToken = extractBearerToken(req.headers.authorization);
    if (!accessToken) {
      res.status(401).json({
        error: 'Unauthorized: Please sign in with Google before updating a Google Sheet.',
      });
      return;
    }

    const {
      spreadsheetId,
      departments = [],
      categories = [],
      products = [],
      orders = [],
      branding = {},
    } = req.body as {
      spreadsheetId?: string;
      departments?: CatalogDepartment[];
      categories?: CatalogCategory[];
      products?: Array<{
        sku: string;
        name: string;
        department?: string;
        category: string;
        subcategory?: string;
        variants: string[];
        basePrice: string;
        oldPrice?: string;
        badge?: string;
        stock: number;
        available?: boolean;
        origin?: string;
        nutritionNote?: string;
        imageUrl?: string;
        description: string;
      }>;
      orders?: Order[];
      branding?: Partial<StoreBranding>;
    };

    if (!spreadsheetId || !isValidSpreadsheetId(spreadsheetId)) {
      res.status(400).json({ error: 'Valid Google Spreadsheet ID is required.' });
      return;
    }

    const cleanId = spreadsheetId.trim();

    try {
      const metaResp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
      const metaData = (await metaResp.json()) as {
        sheets?: Array<{ properties?: { title?: string } }>;
        error?: { message?: string };
      };

      if (!metaResp.ok) {
        res.status(metaResp.status).json({
          error:
            metaData.error?.message ||
            'Could not access the specified Google Sheet. Ensure you have edit permission.',
        });
        return;
      }

      const existingTitles = new Set(
        (metaData.sheets ?? []).map((s) => s.properties?.title).filter(Boolean) as string[],
      );
      const firstSheetTitle =
        (metaData.sheets?.[0]?.properties?.title as string | undefined) || 'Products_Catalog';

      const missingTabs = SHEET_BACKEND_TABS.filter((t) => !existingTitles.has(t));
      if (missingTabs.length > 0) {
        await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}:batchUpdate`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              requests: missingTabs.map((title) => ({
                addSheet: {
                  properties: {
                    title,
                    gridProperties: { frozenRowCount: 1 },
                  },
                },
              })),
            }),
          },
        );
      }

      const productTabTarget =
        existingTitles.has('Products_Catalog') || missingTabs.includes('Products_Catalog')
          ? 'Products_Catalog'
          : firstSheetTitle;

      const productRows = buildProductsSheetRows(products, categories);
      const departmentRows = buildDepartmentsSheetRows(departments, categories);
      const categoryRows = buildCategoriesSheetRows(categories);
      const subcategoryRows = buildSubcategoriesSheetRows(categories, products);
      const orderRows = buildOrdersSheetRows(orders);
      const settingsRows = buildStoreSettingsSheetRows(branding);

      // Clear old rows before rewriting so deleted rows never remain trailing
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}/values:batchClear`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            ranges: [
              productTabTarget,
              'Departments_List',
              'Categories_Hierarchy',
              'Subcategories_List',
              'Orders_Ledger',
              'Store_Settings',
            ],
          }),
        },
      );

      const updateResp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}/values:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            valueInputOption: 'RAW',
            data: [
              { range: `${productTabTarget}!A1`, values: productRows },
              { range: 'Departments_List!A1', values: departmentRows },
              { range: 'Categories_Hierarchy!A1', values: categoryRows },
              { range: 'Subcategories_List!A1', values: subcategoryRows },
              { range: 'Orders_Ledger!A1', values: orderRows },
              { range: 'Store_Settings!A1', values: settingsRows },
            ],
          }),
        },
      );

      if (!updateResp.ok) {
        const errBody = (await updateResp.json()) as { error?: { message?: string } };
        res.status(updateResp.status).json({
          error: errBody.error?.message || 'Failed to update values in Google Sheet.',
        });
        return;
      }

      res.json({
        ok: true,
        spreadsheetId: cleanId,
        syncedAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        counts: {
          departments: departments.length,
          categories: categories.length,
          subcategories: Math.max(0, subcategoryRows.length - 1),
          products: products.length,
          orders: orders.length,
        },
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unexpected error updating Google Sheet.';
      res.status(500).json({ error: msg });
    }
  });

  // 3. Pull/Read Products, Departments, Categories & Subcategories from a linked Google Sheet via Sheets API v4
  app.post('/api/google-sheets/pull', async (req, res) => {
    const accessToken = extractBearerToken(req.headers.authorization);
    if (!accessToken) {
      res.status(401).json({
        error: 'Unauthorized: Please sign in with Google to read private Google Sheets via API.',
      });
      return;
    }

    const { spreadsheetId, currencyCode = 'QAR' } = req.body as {
      spreadsheetId?: string;
      currencyCode?: string;
    };
    if (!spreadsheetId || !isValidSpreadsheetId(spreadsheetId)) {
      res.status(400).json({ error: 'Valid Google Spreadsheet ID is required.' });
      return;
    }

    const cleanId = spreadsheetId.trim();

    try {
      const metaResp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
      const metaData = (await metaResp.json()) as {
        properties?: { title?: string };
        sheets?: Array<{ properties?: { title?: string } }>;
        error?: { message?: string };
      };

      if (!metaResp.ok) {
        res.status(metaResp.status).json({
          error:
            metaData.error?.message ||
            'Unable to read Google Sheet metadata. Verify that you have access to this sheet.',
        });
        return;
      }

      const sheetTitles = (metaData.sheets ?? [])
        .map((s) => s.properties?.title)
        .filter(Boolean) as string[];

      if (sheetTitles.length === 0) {
        res.status(400).json({ error: 'No sheets/tabs found in this Google Spreadsheet.' });
        return;
      }

      const findTab = (candidates: string[]) =>
        sheetTitles.find((t) => candidates.includes(t.toLowerCase()));

      const productSheetName =
        findTab(['products_catalog', 'products', 'catalog']) || sheetTitles[0];
      const deptSheetName = findTab(['departments_list', 'departments']);
      const catSheetName = findTab(['categories_hierarchy', 'categories_list', 'categories']);
      const subSheetName = findTab(['subcategories_list', 'subcategories']);

      const rangesToFetch = [
        productSheetName,
        deptSheetName,
        catSheetName,
        subSheetName,
      ].filter(Boolean) as string[];

      const batchQuery = rangesToFetch
        .map((r) => `ranges=${encodeURIComponent(r)}`)
        .join('&');

      const batchGetResp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}/values:batchGet?${batchQuery}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
      const batchGetData = (await batchGetResp.json()) as {
        valueRanges?: Array<{ range?: string; values?: string[][] }>;
        error?: { message?: string };
      };

      if (!batchGetResp.ok || !Array.isArray(batchGetData.valueRanges)) {
        res.status(batchGetResp.status || 400).json({
          error:
            batchGetData.error?.message ||
            `Failed to read tabs from Google Sheet "${metaData.properties?.title || cleanId}".`,
        });
        return;
      }

      const rowsByTabIndex = (idx: number) => batchGetData.valueRanges?.[idx]?.values ?? [];
      const productRows = rowsByTabIndex(rangesToFetch.indexOf(productSheetName));
      const deptRows = deptSheetName ? rowsByTabIndex(rangesToFetch.indexOf(deptSheetName)) : [];
      const catRows = catSheetName ? rowsByTabIndex(rangesToFetch.indexOf(catSheetName)) : [];
      const subRows = subSheetName ? rowsByTabIndex(rangesToFetch.indexOf(subSheetName)) : [];

      const parsedProducts = parseProductsSheetRows(productRows, currencyCode, productSheetName);
      const parsedDepartments = parseDepartmentsSheetRows(deptRows);
      const parsedCategories = parseCategoriesSheetRows(catRows);
      const parsedSubcategories = parseSubcategoriesSheetRows(subRows);

      if (parsedProducts.length === 0 && parsedCategories.length === 0 && parsedDepartments.length === 0) {
        res.status(400).json({
          error: `Tab "${productSheetName}" has no valid catalog rows. Ensure row 1 contains column headers (sku, name, category, basePrice, oldPrice, stock, imageUrl, description).`,
        });
        return;
      }

      res.json({
        spreadsheetId: cleanId,
        spreadsheetTitle: metaData.properties?.title || 'Store Google Sheet',
        activeTab: productSheetName,
        availableTabs: sheetTitles,
        products: parsedProducts,
        departments: parsedDepartments,
        categories: parsedCategories,
        subcategories: parsedSubcategories,
        syncedAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unexpected error reading Google Sheet.';
      res.status(500).json({ error: msg });
    }
  });

  // ============================================================================
  // Cross-Device Backend Store Sync API (Orders, Customer Profiles & Addresses)
  // ============================================================================
  const SYNC_STORE_PATH = path.resolve(__dirname, '.grocerflow-sync-store.json');

  interface SyncOrderRecord {
    id: string;
    orderNo: string;
    customer: string;
    phone: string;
    status: string;
    total: string;
    address: string;
    itemsCount: number;
    channel: string;
    deliveryFee: string;
    lineItems?: Array<{ name: string; variantQty: string; amount: string }>;
    timestamp: string;
  }

  interface SyncCustomerRecord {
    id: string;
    phoneKey: string;
    phone: string;
    email?: string;
    authProvider?: 'mobile' | 'email' | 'google';
    googleUid?: string;
    name: string;
    pinHash: string;
    passwordHash?: string;
    tenantStore: string;
    storeKey: string;
    status: 'ACTIVE' | 'DISABLED';
    ordersCount: number;
    totalSpentNumeric: number;
    lastOrderNo?: string;
    lastActive: string;
    createdAt: string;
    addresses: Array<Record<string, unknown>>;
    selectedAddressId: string;
  }

  interface SyncPlatformAuthRecord {
    email: string;
    phoneKey: string;
    phone: string;
    name: string;
    role: 'SUPER_ADMIN' | 'MERCHANT' | 'STAFF';
    tenantStore: string;
    passwordHash: string;
    updatedAt: string;
  }

  interface SyncProductRecord {
    id: string;
    name: string;
    sku: string;
    category: string;
    subcategory?: string;
    variants: string[];
    basePrice: string;
    oldPrice?: string;
    badge?: string;
    stock: number;
    available?: boolean;
    description: string;
    origin?: string;
    nutritionNote?: string;
    imageUrl?: string;
    updatedAt: number;
  }

  interface SyncLedger {
    ordersByStore: Record<string, SyncOrderRecord[]>;
    customersByPhone: Record<string, SyncCustomerRecord>;
    platformAuthByEmail: Record<string, SyncPlatformAuthRecord>;
    catalogProductsByStore: Record<string, Record<string, SyncProductRecord>>;
    deletedProductIdsByStore: Record<string, Record<string, number>>;
  }

  const normalizeSyncStoreKey = (raw?: string): string => {
    const cleaned = String(raw || 'daily_essentials')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    return cleaned || 'daily_essentials';
  };

  const normalizeSyncPhoneKey = (raw?: string): string => {
    const digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return '';
    return digits.length > 8 ? digits.slice(-8) : digits;
  };

  const normalizeSyncEmail = (raw?: string): string => String(raw || '').trim().toLowerCase();

  const isValidSyncEmail = (raw: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw);

  const formatSyncPhone = (raw?: string): string => {
    const key = normalizeSyncPhoneKey(raw);
    if (key.length === 8) return `+974 ${key.slice(0, 4)} ${key.slice(4, 8)}`;
    return String(raw || '').trim();
  };

  const hashSyncPin = (pin: string): string => {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
    return `${salt}:${derived}`;
  };

  const verifySyncPin = (pin: string, storedHash: string): boolean => {
    if (!storedHash || !storedHash.includes(':')) return false;
    const [salt, hashHex] = storedHash.split(':');
    if (!salt || !hashHex) return false;
    const derived = crypto.scryptSync(pin, salt, 32);
    const expected = Buffer.from(hashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  };

  const loadSyncLedger = (): SyncLedger => {
    try {
      if (fs.existsSync(SYNC_STORE_PATH)) {
        const raw = fs.readFileSync(SYNC_STORE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as Partial<SyncLedger>;
        return {
          ordersByStore:
            parsed.ordersByStore && typeof parsed.ordersByStore === 'object'
              ? parsed.ordersByStore
              : {},
          customersByPhone:
            parsed.customersByPhone && typeof parsed.customersByPhone === 'object'
              ? parsed.customersByPhone
              : {},
          platformAuthByEmail:
            parsed.platformAuthByEmail && typeof parsed.platformAuthByEmail === 'object'
              ? parsed.platformAuthByEmail
              : {},
          catalogProductsByStore:
            parsed.catalogProductsByStore && typeof parsed.catalogProductsByStore === 'object'
              ? parsed.catalogProductsByStore
              : {},
          deletedProductIdsByStore:
            parsed.deletedProductIdsByStore && typeof parsed.deletedProductIdsByStore === 'object'
              ? parsed.deletedProductIdsByStore
              : {},
        };
      }
    } catch {
      // fall through to clean empty ledger
    }
    return {
      ordersByStore: {},
      customersByPhone: {},
      platformAuthByEmail: {},
      catalogProductsByStore: {},
      deletedProductIdsByStore: {},
    };
  };

  const syncLedger: SyncLedger = loadSyncLedger();

  const persistSyncLedger = () => {
    try {
      const tmpPath = `${SYNC_STORE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(syncLedger, null, 2), 'utf8');
      fs.renameSync(tmpPath, SYNC_STORE_PATH);
    } catch {
      // ignore disk write issues in read-only runtimes; in-memory ledger stays active
    }
  };

  const findCustomerRecord = (opts: {
    phoneKey?: string;
    email?: string;
    customerId?: string;
  }): { recordKey: string; record: SyncCustomerRecord } | null => {
    const cleanPhoneKey = opts.phoneKey || '';
    const cleanEmail = normalizeSyncEmail(opts.email);

    if (cleanPhoneKey && syncLedger.customersByPhone[cleanPhoneKey]) {
      return { recordKey: cleanPhoneKey, record: syncLedger.customersByPhone[cleanPhoneKey] };
    }
    if (cleanEmail) {
      const emailBucket = `email:${cleanEmail}`;
      if (syncLedger.customersByPhone[emailBucket]) {
        return { recordKey: emailBucket, record: syncLedger.customersByPhone[emailBucket] };
      }
      const matchedEntry = Object.entries(syncLedger.customersByPhone).find(
        ([, c]) => normalizeSyncEmail(c.email) === cleanEmail,
      );
      if (matchedEntry) {
        return { recordKey: matchedEntry[0], record: matchedEntry[1] };
      }
    }
    if (opts.customerId) {
      const matchedEntry = Object.entries(syncLedger.customersByPhone).find(
        ([, c]) => c.id === opts.customerId,
      );
      if (matchedEntry) {
        return { recordKey: matchedEntry[0], record: matchedEntry[1] };
      }
    }
    return null;
  };

  const toPublicCustomer = (c: SyncCustomerRecord) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    email: c.email,
    authProvider: c.authProvider || 'mobile',
    tenantStore: c.tenantStore,
    storeKey: c.storeKey,
    status: c.status,
    ordersCount: c.ordersCount,
    totalSpentNumeric: c.totalSpentNumeric,
    lastOrderNo: c.lastOrderNo,
    lastActive: c.lastActive,
    createdAt: c.createdAt,
  });

  const formatDateLabel = () =>
    new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  const getFirebaseWebApiKey = (): string | null => {
    try {
      const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
      if (!fs.existsSync(cfgPath)) return null;
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
      return cfg.apiKey || null;
    } catch {
      return null;
    }
  };

  const verifyFirebaseIdTokenOnServer = async (
    idToken: string,
  ): Promise<{ uid: string; email: string; emailVerified: boolean; displayName?: string } | null> => {
    try {
      const apiKey = getFirebaseWebApiKey();
      if (!apiKey) return null;
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        },
      );
      if (!lookupRes.ok) return null;
      const data = (await lookupRes.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          emailVerified?: boolean;
          displayName?: string;
        }>;
      };
      const user = data.users?.[0];
      if (!user?.localId || !user?.email) return null;
      return {
        uid: user.localId,
        email: normalizeSyncEmail(user.email),
        emailVerified: Boolean(user.emailVerified),
        displayName: user.displayName,
      };
    } catch {
      return null;
    }
  };

  const tryFirebaseEmailAuthOnServer = async (
    mode: 'signUp' | 'signInWithPassword',
    email: string,
    password: string,
  ): Promise<{ uid: string; email: string; displayName?: string } | null> => {
    try {
      const apiKey = getFirebaseWebApiKey();
      if (!apiKey) return null;
      const authRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:${mode}?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, returnSecureToken: false }),
        },
      );
      if (!authRes.ok) return null;
      const data = (await authRes.json()) as {
        localId?: string;
        email?: string;
        displayName?: string;
      };
      if (!data.localId || !data.email) return null;
      return {
        uid: data.localId,
        email: normalizeSyncEmail(data.email),
        displayName: data.displayName,
      };
    } catch {
      return null;
    }
  };

  // Platform Merchant / Team Email or Mobile Registration (scrypt hashed on server)
  app.post('/api/auth/register', (req, res) => {
    const {
      name,
      email,
      phone,
      password,
      role,
      tenantStore,
    } = req.body as {
      name?: string;
      email?: string;
      phone?: string;
      password?: string;
      role?: string;
      tenantStore?: string;
    };

    const cleanName = String(name || '').trim();
    const cleanEmail = normalizeSyncEmail(email);
    const cleanPass = String(password || '').trim();
    const phoneKey = normalizeSyncPhoneKey(phone);
    const formattedPhone = phoneKey ? formatSyncPhone(phoneKey) : '';

    if (!cleanName || !isValidSyncEmail(cleanEmail)) {
      res.status(400).json({ ok: false, error: 'Valid name and email address are required.' });
      return;
    }
    if (cleanPass.length < 4) {
      res.status(400).json({ ok: false, error: 'Password must be at least 4 characters.' });
      return;
    }

    if (syncLedger.platformAuthByEmail[cleanEmail]) {
      res.status(409).json({ ok: false, error: 'An account with this email already exists.' });
      return;
    }
    if (
      phoneKey &&
      Object.values(syncLedger.platformAuthByEmail).some((u) => u.phoneKey === phoneKey)
    ) {
      res.status(409).json({ ok: false, error: 'An account with this mobile number already exists.' });
      return;
    }

    const safeRole: SyncPlatformAuthRecord['role'] =
      role === 'STAFF' ? 'STAFF' : 'MERCHANT';

    const record: SyncPlatformAuthRecord = {
      email: cleanEmail,
      phoneKey,
      phone: formattedPhone,
      name: cleanName,
      role: safeRole,
      tenantStore: String(tenantStore || '').trim() || 'Daily Essentials',
      passwordHash: hashSyncPin(cleanPass),
      updatedAt: new Date().toISOString(),
    };
    syncLedger.platformAuthByEmail[cleanEmail] = record;
    persistSyncLedger();

    res.json({
      ok: true,
      user: {
        email: record.email,
        phone: record.phone,
        name: record.name,
        role: record.role,
        tenantStore: record.tenantStore,
      },
    });
  });

  // Platform Merchant / Team Login with Email OR Mobile Number + Password
  app.post('/api/auth/login', async (req, res) => {
    const { identifier, password } = req.body as {
      identifier?: string;
      password?: string;
    };
    const trimmedIdentifier = String(identifier || '').trim();
    const cleanPass = String(password || '').trim();
    if (!trimmedIdentifier || cleanPass.length < 4) {
      res.status(400).json({ ok: false, error: 'Email or mobile number and password are required.' });
      return;
    }

    let matched: SyncPlatformAuthRecord | undefined;
    if (trimmedIdentifier.includes('@')) {
      matched = syncLedger.platformAuthByEmail[normalizeSyncEmail(trimmedIdentifier)];
    } else {
      const phoneKey = normalizeSyncPhoneKey(trimmedIdentifier);
      if (phoneKey.length >= 8) {
        matched = Object.values(syncLedger.platformAuthByEmail).find(
          (u) => u.phoneKey === phoneKey,
        );
      }
    }

    if (!matched && trimmedIdentifier.includes('@') && isValidSyncEmail(normalizeSyncEmail(trimmedIdentifier))) {
      const cleanEmail = normalizeSyncEmail(trimmedIdentifier);
      const fbUser = await tryFirebaseEmailAuthOnServer('signInWithPassword', cleanEmail, cleanPass);
      if (fbUser) {
        res.json({
          ok: true,
          user: {
            email: fbUser.email,
            phone: '',
            name: fbUser.displayName?.trim() || fbUser.email.split('@')[0] || 'Merchant User',
            role: 'MERCHANT',
            tenantStore: 'Daily Essentials',
          },
        });
        return;
      }
    }

    if (!matched) {
      res.status(404).json({ ok: false, error: 'No server credential record for this user yet.' });
      return;
    }

    if (!verifySyncPin(cleanPass, matched.passwordHash)) {
      res.status(401).json({ ok: false, error: 'Invalid password for this account. Please try again.' });
      return;
    }

    res.json({
      ok: true,
      user: {
        email: matched.email,
        phone: matched.phone,
        name: matched.name,
        role: matched.role,
        tenantStore: matched.tenantStore,
      },
    });
  });

  // Pull synced orders, store customer directory, and optional current customer profile
  app.get('/api/store-sync/pull', (req, res) => {
    const storeKey = normalizeSyncStoreKey(
      typeof req.query.storeKey === 'string' ? req.query.storeKey : undefined,
    );
    const phoneKey = normalizeSyncPhoneKey(
      typeof req.query.phoneKey === 'string' ? req.query.phoneKey : undefined,
    );
    const emailQuery = normalizeSyncEmail(
      typeof req.query.email === 'string' ? req.query.email : undefined,
    );

    const orders = syncLedger.ordersByStore[storeKey] || [];
    const storeCustomers = Object.values(syncLedger.customersByPhone).map(toPublicCustomer);
    const activeCust = findCustomerRecord({ phoneKey, email: emailQuery })?.record;
    const catalogProducts = Object.values(syncLedger.catalogProductsByStore[storeKey] || {});
    const deletedProductIds = Object.keys(syncLedger.deletedProductIdsByStore[storeKey] || {});

    res.json({
      ok: true,
      storeKey,
      orders,
      storeCustomers,
      catalogProducts,
      deletedProductIds,
      customerProfile: activeCust
        ? {
            name: activeCust.name,
            phone: activeCust.phone,
            email: activeCust.email,
            authProvider: activeCust.authProvider || 'mobile',
            status: activeCust.status,
            addresses: activeCust.addresses || [],
            selectedAddressId: activeCust.selectedAddressId || '',
          }
        : null,
      syncedAt: new Date().toISOString(),
    });
  });

  // Customer Sign Up (supports Mobile Number + 4-digit PIN OR Email + Password)
  app.post('/api/store-sync/customer-signup', (req, res) => {
    const {
      storeKey: rawStoreKey,
      storeName,
      name,
      phone,
      pin,
      email,
      password,
      authMethod,
      addresses,
      selectedAddressId,
    } = req.body as {
      storeKey?: string;
      storeName?: string;
      name?: string;
      phone?: string;
      pin?: string;
      email?: string;
      password?: string;
      authMethod?: 'mobile' | 'email';
      addresses?: Array<Record<string, unknown>>;
      selectedAddressId?: string;
    };

    const phoneKey = normalizeSyncPhoneKey(phone);
    const cleanEmail = normalizeSyncEmail(email);
    const cleanPin = String(pin || '').replace(/\D/g, '');
    const cleanPassword = String(password || '').trim();
    const isEmailSignup = authMethod === 'email' || (Boolean(cleanEmail) && Boolean(cleanPassword));

    if (isEmailSignup) {
      if (!isValidSyncEmail(cleanEmail)) {
        res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
        return;
      }
      if (cleanPassword.length < 6) {
        res.status(400).json({ ok: false, error: 'Password must be at least 6 characters.' });
        return;
      }
    } else {
      if (phoneKey.length < 8) {
        res.status(400).json({ ok: false, error: 'Valid 8-digit Qatar mobile number is required.' });
        return;
      }
      if (cleanPin.length !== 4) {
        res.status(400).json({ ok: false, error: 'A 4-digit PIN is required.' });
        return;
      }
    }

    const storeKey = normalizeSyncStoreKey(rawStoreKey);
    const formattedPhone = phoneKey ? formatSyncPhone(phoneKey) : '';
    const matched = findCustomerRecord({
      phoneKey: phoneKey || undefined,
      email: cleanEmail || undefined,
    });
    const existing = matched?.record;

    if (existing && existing.status === 'DISABLED') {
      res.status(403).json({
        ok: false,
        error: 'This customer account has been disabled by the store administrator.',
      });
      return;
    }

    const nowLabel = formatDateLabel();
    const cleanName =
      String(name || '').trim() ||
      existing?.name ||
      (cleanEmail ? cleanEmail.split('@')[0] : 'Customer');
    const recordKey = matched?.recordKey || (phoneKey ? phoneKey : `email:${cleanEmail}`);

    const record: SyncCustomerRecord = existing
      ? {
          ...existing,
          name: cleanName,
          phone: formattedPhone || existing.phone,
          phoneKey: phoneKey || existing.phoneKey,
          email: cleanEmail || existing.email,
          authProvider: isEmailSignup ? 'email' : existing.authProvider || 'mobile',
          pinHash: cleanPin.length === 4 ? hashSyncPin(cleanPin) : existing.pinHash,
          passwordHash: cleanPassword ? hashSyncPin(cleanPassword) : existing.passwordHash,
          tenantStore: String(storeName || '').trim() || existing.tenantStore || 'Daily Essentials',
          storeKey,
          lastActive: nowLabel,
          addresses: Array.isArray(addresses) && addresses.length > 0 ? addresses : existing.addresses,
          selectedAddressId:
            typeof selectedAddressId === 'string' && selectedAddressId
              ? selectedAddressId
              : existing.selectedAddressId,
        }
      : {
          id: `cust-${(phoneKey || cleanEmail.replace(/[^a-z0-9]/g, '')).slice(0, 16)}-${Date.now().toString(36)}`,
          phoneKey,
          phone: formattedPhone,
          email: cleanEmail || undefined,
          authProvider: isEmailSignup ? 'email' : 'mobile',
          name: cleanName,
          pinHash: cleanPin.length === 4 ? hashSyncPin(cleanPin) : '',
          passwordHash: cleanPassword ? hashSyncPin(cleanPassword) : undefined,
          tenantStore: String(storeName || '').trim() || 'Daily Essentials',
          storeKey,
          status: 'ACTIVE',
          ordersCount: 0,
          totalSpentNumeric: 0,
          lastActive: nowLabel,
          createdAt: nowLabel,
          addresses: Array.isArray(addresses) ? addresses : [],
          selectedAddressId: typeof selectedAddressId === 'string' ? selectedAddressId : '',
        };

    if (matched?.recordKey && matched.recordKey !== recordKey) {
      delete syncLedger.customersByPhone[matched.recordKey];
    }
    syncLedger.customersByPhone[recordKey] = record;
    persistSyncLedger();

    if (isEmailSignup && cleanEmail && cleanPassword) {
      void tryFirebaseEmailAuthOnServer('signUp', cleanEmail, cleanPassword);
    }

    res.json({
      ok: true,
      customer: toPublicCustomer(record),
      profile: {
        name: record.name,
        phone: record.phone,
        email: record.email,
        authProvider: record.authProvider || 'mobile',
        status: record.status,
        addresses: record.addresses,
        selectedAddressId: record.selectedAddressId,
      },
    });
  });

  // Customer Log In across any device (Mobile + 4-digit PIN OR Email + Password)
  app.post('/api/store-sync/customer-login', async (req, res) => {
    const {
      storeKey: rawStoreKey,
      storeName,
      phone,
      pin,
      email,
      password,
      authMethod,
    } = req.body as {
      storeKey?: string;
      storeName?: string;
      phone?: string;
      pin?: string;
      email?: string;
      password?: string;
      authMethod?: 'mobile' | 'email';
    };

    const phoneKey = normalizeSyncPhoneKey(phone);
    const cleanEmail = normalizeSyncEmail(email);
    const cleanPin = String(pin || '').replace(/\D/g, '');
    const cleanPassword = String(password || '').trim();
    const isEmailLogin = authMethod === 'email' || (Boolean(cleanEmail) && Boolean(cleanPassword));

    if (isEmailLogin) {
      if (!isValidSyncEmail(cleanEmail) || cleanPassword.length < 4) {
        res.status(400).json({ ok: false, error: 'Valid email address and password are required.' });
        return;
      }
    } else if (phoneKey.length < 8 || cleanPin.length !== 4) {
      res.status(400).json({ ok: false, error: 'Valid 8-digit phone and 4-digit PIN are required.' });
      return;
    }

    const storeKey = normalizeSyncStoreKey(rawStoreKey);
    const matched = findCustomerRecord(
      isEmailLogin ? { email: cleanEmail } : { phoneKey },
    );
    let existing = matched?.record;

    if (!existing && isEmailLogin) {
      const fbUser = await tryFirebaseEmailAuthOnServer(
        'signInWithPassword',
        cleanEmail,
        cleanPassword,
      );
      if (fbUser) {
        const nowLabel = formatDateLabel();
        const createdFromFb: SyncCustomerRecord = {
          id: `cust-e-${fbUser.uid.slice(0, 12)}`,
          phoneKey: '',
          phone: '',
          email: fbUser.email,
          authProvider: 'email',
          name: fbUser.displayName?.trim() || fbUser.email.split('@')[0] || 'Customer',
          pinHash: '',
          passwordHash: hashSyncPin(cleanPassword),
          tenantStore: String(storeName || '').trim() || 'Daily Essentials',
          storeKey,
          status: 'ACTIVE',
          ordersCount: 0,
          totalSpentNumeric: 0,
          lastActive: nowLabel,
          createdAt: nowLabel,
          addresses: [],
          selectedAddressId: '',
        };
        syncLedger.customersByPhone[`email:${fbUser.email}`] = createdFromFb;
        persistSyncLedger();
        existing = createdFromFb;
      }
    }

    if (!existing) {
      res.status(404).json({
        ok: false,
        error: isEmailLogin
          ? 'No customer account found for this email — switch to Sign Up to register.'
          : 'No customer account found for this number — switch to Sign Up to register.',
      });
      return;
    }

    if (existing.status === 'DISABLED') {
      res.status(403).json({
        ok: false,
        error: 'This customer account has been disabled by the store administrator.',
      });
      return;
    }

    if (isEmailLogin) {
      if (!existing.passwordHash || !verifySyncPin(cleanPassword, existing.passwordHash)) {
        res.status(401).json({
          ok: false,
          error: 'Invalid email or password. Please try again.',
        });
        return;
      }
    } else if (existing.pinHash && !verifySyncPin(cleanPin, existing.pinHash)) {
      res.status(401).json({
        ok: false,
        error: 'Invalid 4-digit PIN for this Qatar mobile number.',
      });
      return;
    }

    existing.lastActive = formatDateLabel();
    if (!isEmailLogin && !existing.pinHash && cleanPin.length === 4) {
      existing.pinHash = hashSyncPin(cleanPin);
    }
    if (storeName && String(storeName).trim()) {
      existing.tenantStore = String(storeName).trim();
    }
    existing.storeKey = storeKey;
    persistSyncLedger();

    const storeOrders = (syncLedger.ordersByStore[storeKey] || []).filter(
      (o) => existing.phoneKey && normalizeSyncPhoneKey(o.phone) === existing.phoneKey,
    );

    res.json({
      ok: true,
      customer: toPublicCustomer(existing),
      profile: {
        name: existing.name,
        phone: existing.phone,
        email: existing.email,
        authProvider: existing.authProvider || 'mobile',
        status: existing.status,
        addresses: existing.addresses || [],
        selectedAddressId: existing.selectedAddressId || '',
      },
      orders: storeOrders,
    });
  });

  // Customer Google Sign-In Verification & Profile Sync
  app.post('/api/store-sync/customer-google', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!bearer) {
      res.status(401).json({ ok: false, error: 'Google sign-in token is required.' });
      return;
    }

    const verified = await verifyFirebaseIdTokenOnServer(bearer);
    if (!verified || !verified.emailVerified) {
      res.status(401).json({ ok: false, error: 'Unable to verify Google account.' });
      return;
    }

    const { storeKey: rawStoreKey, storeName, name } = req.body as {
      storeKey?: string;
      storeName?: string;
      name?: string;
    };
    const storeKey = normalizeSyncStoreKey(rawStoreKey);
    const nowLabel = formatDateLabel();
    const matched = findCustomerRecord({ email: verified.email });
    const existing = matched?.record;

    if (existing && existing.status === 'DISABLED') {
      res.status(403).json({
        ok: false,
        error: 'This customer account has been disabled by the store administrator.',
      });
      return;
    }

    const resolvedName =
      String(name || '').trim() ||
      verified.displayName?.trim() ||
      existing?.name ||
      verified.email.split('@')[0];
    const recordKey = matched?.recordKey || `email:${verified.email}`;

    const record: SyncCustomerRecord = existing
      ? {
          ...existing,
          name: resolvedName,
          email: verified.email,
          googleUid: verified.uid,
          authProvider: 'google',
          tenantStore: String(storeName || '').trim() || existing.tenantStore || 'Daily Essentials',
          storeKey,
          lastActive: nowLabel,
        }
      : {
          id: `cust-g-${verified.uid.slice(0, 12)}`,
          phoneKey: '',
          phone: '',
          email: verified.email,
          googleUid: verified.uid,
          authProvider: 'google',
          name: resolvedName,
          pinHash: '',
          tenantStore: String(storeName || '').trim() || 'Daily Essentials',
          storeKey,
          status: 'ACTIVE',
          ordersCount: 0,
          totalSpentNumeric: 0,
          lastActive: nowLabel,
          createdAt: nowLabel,
          addresses: [],
          selectedAddressId: '',
        };

    syncLedger.customersByPhone[recordKey] = record;
    persistSyncLedger();

    const storeOrders = (syncLedger.ordersByStore[storeKey] || []).filter(
      (o) => record.phoneKey && normalizeSyncPhoneKey(o.phone) === record.phoneKey,
    );

    res.json({
      ok: true,
      customer: toPublicCustomer(record),
      profile: {
        name: record.name,
        phone: record.phone,
        email: record.email,
        authProvider: record.authProvider,
        status: record.status,
        addresses: record.addresses || [],
        selectedAddressId: record.selectedAddressId || '',
      },
      orders: storeOrders,
    });
  });

  // Update Customer Profile (name, phone, email, PIN, saved delivery addresses)
  app.post('/api/store-sync/customer-profile', (req, res) => {
    const {
      storeKey: rawStoreKey,
      storeName,
      phone,
      email,
      name,
      newPin,
      addresses,
      selectedAddressId,
    } = req.body as {
      storeKey?: string;
      storeName?: string;
      phone?: string;
      email?: string;
      name?: string;
      newPin?: string;
      addresses?: Array<Record<string, unknown>>;
      selectedAddressId?: string;
    };

    const phoneKey = normalizeSyncPhoneKey(phone);
    const cleanEmail = normalizeSyncEmail(email);
    if (phoneKey.length < 8 && !isValidSyncEmail(cleanEmail)) {
      res.status(400).json({ ok: false, error: 'Valid customer phone or email is required.' });
      return;
    }

    const storeKey = normalizeSyncStoreKey(rawStoreKey);
    const formattedPhone = phoneKey ? formatSyncPhone(phoneKey) : '';
    const nowLabel = formatDateLabel();
    const matched = findCustomerRecord({
      phoneKey: phoneKey || undefined,
      email: cleanEmail || undefined,
    });
    const existing = matched?.record;

    if (existing && existing.status === 'DISABLED') {
      res.status(403).json({
        ok: false,
        error: 'This customer account has been disabled by the store administrator.',
      });
      return;
    }

    const cleanNewPin = newPin ? String(newPin).replace(/\D/g, '') : '';
    const recordKey = matched?.recordKey || (phoneKey ? phoneKey : `email:${cleanEmail}`);
    const updated: SyncCustomerRecord = existing
      ? {
          ...existing,
          name: String(name || '').trim() || existing.name,
          phone: formattedPhone || existing.phone,
          phoneKey: phoneKey || existing.phoneKey,
          email: cleanEmail || existing.email,
          tenantStore: String(storeName || '').trim() || existing.tenantStore || 'Daily Essentials',
          storeKey,
          lastActive: nowLabel,
          pinHash: cleanNewPin.length === 4 ? hashSyncPin(cleanNewPin) : existing.pinHash,
          addresses: Array.isArray(addresses) ? addresses : existing.addresses,
          selectedAddressId:
            typeof selectedAddressId === 'string'
              ? selectedAddressId
              : existing.selectedAddressId,
        }
      : {
          id: `cust-${(phoneKey || cleanEmail.replace(/[^a-z0-9]/g, '')).slice(0, 16)}-${Date.now().toString(36)}`,
          phoneKey,
          phone: formattedPhone,
          email: cleanEmail || undefined,
          authProvider: phoneKey ? 'mobile' : 'email',
          name: String(name || '').trim() || 'Storefront Customer',
          pinHash: cleanNewPin.length === 4 ? hashSyncPin(cleanNewPin) : '',
          tenantStore: String(storeName || '').trim() || 'Daily Essentials',
          storeKey,
          status: 'ACTIVE',
          ordersCount: 0,
          totalSpentNumeric: 0,
          lastActive: nowLabel,
          createdAt: nowLabel,
          addresses: Array.isArray(addresses) ? addresses : [],
          selectedAddressId: typeof selectedAddressId === 'string' ? selectedAddressId : '',
        };

    syncLedger.customersByPhone[recordKey] = updated;
    persistSyncLedger();

    res.json({
      ok: true,
      customer: toPublicCustomer(updated),
      profile: {
        name: updated.name,
        phone: updated.phone,
        email: updated.email,
        authProvider: updated.authProvider || 'mobile',
        status: updated.status,
        addresses: updated.addresses,
        selectedAddressId: updated.selectedAddressId,
      },
    });
  });

  // Admin: Enable or disable a storefront customer
  app.post('/api/store-sync/customer-status', (req, res) => {
    const { customerId, phone, email, status } = req.body as {
      customerId?: string;
      phone?: string;
      email?: string;
      status?: 'ACTIVE' | 'DISABLED';
    };
    const nextStatus: 'ACTIVE' | 'DISABLED' = status === 'DISABLED' ? 'DISABLED' : 'ACTIVE';
    const phoneKey = normalizeSyncPhoneKey(phone);
    const found = findCustomerRecord({ phoneKey, email, customerId });
    if (found) {
      found.record.status = nextStatus;
      persistSyncLedger();
    }
    res.json({ ok: true });
  });

  // Admin: Delete a storefront customer
  app.post('/api/store-sync/customer-delete', (req, res) => {
    const { customerId, phone, email } = req.body as {
      customerId?: string;
      phone?: string;
      email?: string;
    };
    const phoneKey = normalizeSyncPhoneKey(phone);
    const found = findCustomerRecord({ phoneKey, email, customerId });
    if (found) {
      delete syncLedger.customersByPhone[found.recordKey];
      persistSyncLedger();
    }
    res.json({ ok: true });
  });

  // Create/Sync a new customer order and update customer stats automatically
  app.post('/api/store-sync/order', (req, res) => {
    const {
      storeKey: rawStoreKey,
      storeName,
      order,
    } = req.body as {
      storeKey?: string;
      storeName?: string;
      order?: SyncOrderRecord;
    };
    if (!order || !order.orderNo) {
      res.status(400).json({ ok: false, error: 'Order payload is required.' });
      return;
    }

    const storeKey = normalizeSyncStoreKey(rawStoreKey);
    const list = syncLedger.ordersByStore[storeKey] || [];
    const existingIdx = list.findIndex(
      (o) => (order.id && o.id === order.id) || (order.orderNo && o.orderNo === order.orderNo),
    );
    if (existingIdx >= 0) {
      list[existingIdx] = { ...list[existingIdx], ...order };
    } else {
      list.unshift(order);
    }
    syncLedger.ordersByStore[storeKey] = list;

    const phoneKey = normalizeSyncPhoneKey(order.phone);
    if (phoneKey) {
      const amount = Number.parseFloat(String(order.total || '').replace(/[^0-9.]/g, '')) || 0;
      const formattedPhone = formatSyncPhone(phoneKey);
      const nowLabel = formatDateLabel();
      const existingCust = syncLedger.customersByPhone[phoneKey];
      if (existingCust) {
        existingCust.name =
          order.customer && order.customer !== order.phone ? order.customer : existingCust.name;
        existingCust.tenantStore = String(storeName || '').trim() || existingCust.tenantStore;
        existingCust.storeKey = storeKey;
        if (existingIdx < 0) {
          existingCust.ordersCount += 1;
          existingCust.totalSpentNumeric += amount;
        }
        existingCust.lastOrderNo = order.orderNo;
        existingCust.lastActive = 'Just now';
      } else {
        syncLedger.customersByPhone[phoneKey] = {
          id: `cust-${phoneKey}-${Date.now().toString(36)}`,
          phoneKey,
          phone: formattedPhone,
          name: order.customer || formattedPhone || 'Customer',
          pinHash: '',
          tenantStore: String(storeName || '').trim() || 'Daily Essentials',
          storeKey,
          status: 'ACTIVE',
          ordersCount: 1,
          totalSpentNumeric: amount,
          lastOrderNo: order.orderNo,
          lastActive: 'Just now',
          createdAt: nowLabel,
          addresses: [],
          selectedAddressId: '',
        };
      }
    }

    persistSyncLedger();
    res.json({ ok: true, order });
  });

  // Update Order Status from Merchant Order Manager
  app.post('/api/store-sync/order-status', (req, res) => {
    const {
      storeKey: rawStoreKey,
      orderId,
      status,
    } = req.body as {
      storeKey?: string;
      orderId?: string;
      status?: string;
    };
    if (!orderId || !status) {
      res.status(400).json({ ok: false, error: 'orderId and status are required.' });
      return;
    }

    const storeKey = normalizeSyncStoreKey(rawStoreKey);
    const list = syncLedger.ordersByStore[storeKey] || [];
    const target = list.find((o) => o.id === orderId || o.orderNo === orderId);
    if (target) {
      target.status = status;
      persistSyncLedger();
    }
    res.json({ ok: true });
  });

  // Sync catalog product additions & price/stock/image updates across devices and tabs
  app.post('/api/store-sync/catalog-product', (req, res) => {
    const {
      storeKey: rawStoreKey,
      product,
      products: incomingList,
    } = req.body as {
      storeKey?: string;
      product?: SyncProductRecord;
      products?: SyncProductRecord[];
    };

    const itemsToUpsert = Array.isArray(incomingList)
      ? incomingList
      : product
        ? [product]
        : [];
    if (itemsToUpsert.length === 0) {
      res.status(400).json({ ok: false, error: 'Product payload is required.' });
      return;
    }

    const storeKey = normalizeSyncStoreKey(rawStoreKey);
    if (!syncLedger.catalogProductsByStore[storeKey]) {
      syncLedger.catalogProductsByStore[storeKey] = {};
    }
    if (!syncLedger.deletedProductIdsByStore[storeKey]) {
      syncLedger.deletedProductIdsByStore[storeKey] = {};
    }

    const storeProducts = syncLedger.catalogProductsByStore[storeKey];
    const storeDeleted = syncLedger.deletedProductIdsByStore[storeKey];
    const nowTs = Date.now();

    itemsToUpsert.forEach((item) => {
      if (!item || !item.id || !item.name) return;
      const incomingTs = Number(item.updatedAt) || nowTs;
      const prev = storeProducts[item.id];
      if (prev && prev.updatedAt > incomingTs) {
        return;
      }
      storeProducts[item.id] = {
        ...item,
        stock: Number.isFinite(Number(item.stock)) ? Math.max(0, Number(item.stock)) : 0,
        updatedAt: incomingTs,
      };
      delete storeDeleted[item.id];
    });

    persistSyncLedger();
    res.json({ ok: true, count: itemsToUpsert.length });
  });

  // Sync catalog product deletions across devices and tabs
  app.post('/api/store-sync/catalog-product-delete', (req, res) => {
    const {
      storeKey: rawStoreKey,
      productId,
      deletedAt,
    } = req.body as {
      storeKey?: string;
      productId?: string;
      deletedAt?: number;
    };
    if (!productId) {
      res.status(400).json({ ok: false, error: 'productId is required.' });
      return;
    }

    const storeKey = normalizeSyncStoreKey(rawStoreKey);
    if (!syncLedger.catalogProductsByStore[storeKey]) {
      syncLedger.catalogProductsByStore[storeKey] = {};
    }
    if (!syncLedger.deletedProductIdsByStore[storeKey]) {
      syncLedger.deletedProductIdsByStore[storeKey] = {};
    }

    delete syncLedger.catalogProductsByStore[storeKey][productId];
    syncLedger.deletedProductIdsByStore[storeKey][productId] = Number(deletedAt) || Date.now();
    persistSyncLedger();
    res.json({ ok: true });
  });

  const serveDynamicManifest = (req: express.Request, res: express.Response) => {
    const slugParam = typeof req.params.slug === 'string' ? req.params.slug.trim() : '';
    const querySlug = typeof req.query.slug === 'string' ? req.query.slug.trim() : '';
    const slug = slugParam || querySlug;
    const rawName =
      typeof req.query.name === 'string' && req.query.name.trim()
        ? req.query.name.trim()
        : slug
          ? slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())
          : process.env.VITE_STORE_NAME;

    const manifest = buildPwaManifest({
      storeName: rawName,
      description:
        typeof req.query.description === 'string' ? req.query.description : undefined,
      themeColor:
        typeof req.query.themeColor === 'string' ? req.query.themeColor : undefined,
      backgroundColor:
        typeof req.query.backgroundColor === 'string' ? req.query.backgroundColor : undefined,
      customAppIconUrl: typeof req.query.icon === 'string' ? req.query.icon : undefined,
    });

    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.json(manifest);
  };

  app.get('/api/manifest.webmanifest', serveDynamicManifest);
  app.get('/api/manifest/:slug', serveDynamicManifest);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      plugins: [
        {
          name: 'disable-vite-client-ws-when-hmr-off',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs')) {
              const startMarker = 'const transport = normalizeModuleRunnerTransport(';
              const endMarker = 'let willUnload = false;';
              const startIdx = code.indexOf(startMarker);
              const endIdx = code.indexOf(endMarker, startIdx);
              if (startIdx !== -1 && endIdx !== -1) {
                return (
                  code.slice(0, startIdx) +
                  'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });\n' +
                  code.slice(endIdx)
                );
              }
            }
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GrocerFlow server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GrocerFlow server:', err);
  process.exit(1);
});
