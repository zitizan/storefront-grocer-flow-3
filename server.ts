import express from 'express';
import dns from 'dns/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const DEMO_SHEET_CSV = `sku,name,category,variants,basePrice,stock,imageUrl,description
GF-PRD-104,Organic Hass Avocados,Produce,"500g | 1 kg | 2 kg",$4.50 / kg,140,/src/assets/images/banner_organic_produce_1795867572679.jpg,"Hand-picked Organic Hass Avocados, rich in creamy flavor and synced with live inventory."
GF-DAI-209,Pasture-Raised Farm Eggs,Dairy & Eggs,"Pack of 6 | Pack of 12",$3.80 / pack,95,/src/assets/images/banner_weekend_dairy_1795867573216.jpg,"Golden-yolk eggs sourced daily from free-roaming hens raised on open green pastures."
GF-BAK-088,Artisan Sourdough Loaf,Bakery,"500g | 900g",$5.25 / pcs,28,/src/assets/images/landing_hero_storefront_1795867571903.jpg,"Slow-fermented 36-hour stoneground sourdough baked every morning for a blistered crust."
GF-PRD-312,Vine-Ripened Heirloom Tomatoes,Produce,"500g | 1 kg",$3.90 / kg,64,/src/assets/images/banner_organic_produce_1795867572679.jpg,"Sweet, sun-ripened organic heirloom tomatoes harvested daily for salads and sauces."
GF-DAI-415,Artisanal Greek Strained Yogurt,Dairy & Eggs,"450g Tub | 900g Tub",$4.20 / tub,52,/src/assets/images/banner_weekend_dairy_1795867573216.jpg,"Thick, probiotic-rich strained sheep and cow milk yogurt crafted in small batches."
GF-BAK-520,French Cultured Butter Croissants,Bakery,"Box of 4 | Box of 8",$6.50 / box,34,/src/assets/images/landing_hero_storefront_1795867571903.jpg,"Flaky, golden-laminated pastries baked with 84% European cultured butter."`;

function normalizeImageLink(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  // Convert Google Drive share links (https://drive.google.com/file/d/FILE_ID/view...) to direct view URL
  const driveMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveMatch?.[1]) {
    return `https://drive.google.com/uc?export=view&id=${driveMatch[1]}`;
  }
  return trimmed;
}

function normalizeGoogleSheetCsvUrl(inputUrl: string): { isDemo: boolean; csvUrl: string } {
  const trimmed = inputUrl.trim();
  if (
    trimmed.includes('1GrocerFlowCatalogAutoSyncDemoSheet2026') ||
    trimmed.endsWith('/api/google-sheet-demo.csv')
  ) {
    return { isDemo: true, csvUrl: '/api/google-sheet-demo.csv' };
  }

  // already a published CSV or export CSV link
  if (trimmed.includes('output=csv') || trimmed.includes('format=csv')) {
    return { isDemo: false, csvUrl: trimmed };
  }

  // Standard Google Sheet URL: https://docs.google.com/spreadsheets/d/<ID>/edit#gid=<GID>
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

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseCatalogCsv(csvText: string) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return [];
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));

  const findIdx = (candidates: string[], fallback: number) => {
    const idx = headers.findIndex((h) => candidates.includes(h));
    return idx >= 0 ? idx : fallback;
  };

  const skuIdx = findIdx(['sku', 'productsku', 'code', 'id'], 0);
  const nameIdx = findIdx(['name', 'productname', 'title', 'product'], 1);
  const catIdx = findIdx(['category', 'department', 'group'], 2);
  const varIdx = findIdx(['variants', 'weightvariants', 'sizes', 'weights'], 3);
  const priceIdx = findIdx(['baseprice', 'price', 'unitprice'], 4);
  const stockIdx = findIdx(['stock', 'qty', 'quantity', 'inventory'], 5);
  const imgIdx = findIdx(['imageurl', 'image', 'img', 'photourl', 'photo', 'picture'], 6);
  const descIdx = findIdx(['description', 'desc', 'details'], 7);

  return lines
    .slice(1)
    .map((line, index) => {
      const cols = parseCsvLine(line);
      const name = cols[nameIdx] || '';
      const sku = cols[skuIdx] || `GF-IMP-${100 + index}`;
      if (!name) return null;
      const rawVariants = cols[varIdx] || '500g | 1 kg';
      const variants = rawVariants
        .split(/[|;,]/)
        .map((v) => v.trim())
        .filter(Boolean);
      const imageUrl = normalizeImageLink(cols[imgIdx] || '');
      return {
        sku,
        name,
        category: cols[catIdx] || 'Produce',
        variants: variants.length > 0 ? variants : ['Standard'],
        basePrice: cols[priceIdx] || '$4.00 / kg',
        stock: Number.parseInt(cols[stockIdx] || '25', 10) || 0,
        imageUrl: imageUrl || undefined,
        description:
          cols[descIdx] || `Fresh ${name} synced directly from Google Sheets catalog.`,
      };
    })
    .filter(Boolean);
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

  // Google Sheets Catalog & Product Images Auto-Sync endpoint
  app.post('/api/sync-google-sheet', async (req, res) => {
    const { sheetUrl } = req.body as { sheetUrl?: string };
    if (!sheetUrl || !sheetUrl.trim()) {
      res.status(400).json({ error: 'Please paste a Google Sheet link or CSV export URL.' });
      return;
    }

    const { isDemo, csvUrl } = normalizeGoogleSheetCsvUrl(sheetUrl);

    try {
      let csvText = DEMO_SHEET_CSV;
      if (!isDemo) {
        const response = await fetch(csvUrl, {
          headers: {
            Accept: 'text/csv,text/plain,*/*',
            'User-Agent': 'GrocerFlow-SheetSync/1.0',
          },
        });
        if (!response.ok) {
          res.status(502).json({
            error: `Could not fetch Google Sheet (HTTP ${response.status}). Make sure your Google Sheet sharing is set to "Anyone with the link can view" or "Published to the web (CSV)".`,
          });
          return;
        }
        csvText = await response.text();
        if (csvText.trim().startsWith('<!DOCTYPE html') || csvText.trim().startsWith('<html')) {
          res.status(400).json({
            error:
              'Google Sheet returned a sign-in page instead of CSV data. In Google Sheets, click Share → change General Access to "Anyone with the link → Viewer", then click Sync again.',
          });
          return;
        }
      }

      const parsedProducts = parseCatalogCsv(csvText);
      if (parsedProducts.length === 0) {
        res.status(400).json({
          error:
            'No valid product rows found. Ensure row 1 has headers: sku, name, category, variants, basePrice, stock, imageUrl, description.',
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

  // 1. Create a new multi-tab Google Sheet for the store and populate all 4 backend tabs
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
      products = [],
      categories = [],
      orders = [],
      branding = {},
    } = req.body as {
      storeName?: string;
      products?: Array<{
        sku: string;
        name: string;
        category: string;
        subcategory?: string;
        variants?: string[];
        basePrice: string;
        oldPrice?: string;
        badge?: string;
        stock: number;
        available?: boolean;
        origin?: string;
        nutritionNote?: string;
        imageUrl?: string;
        description?: string;
      }>;
      categories?: Array<{
        id: string;
        name: string;
        department: string;
        subcategories: string[];
        active: boolean;
        imageUrl?: string;
      }>;
      orders?: Array<{
        orderNo: string;
        customer: string;
        phone: string;
        status: string;
        total: string;
        address: string;
        itemsCount: number;
        channel: string;
        deliveryFee: string;
        timestamp: string;
      }>;
      branding?: {
        storeName?: string;
        customDomain?: string;
        whatsappNumber?: string;
        freeDeliveryThreshold?: string;
        orderTemplate?: string;
      };
    };

    const sheetTitle = `${(storeName || branding.storeName || 'Daily Essentials').trim()} — GrocerFlow Store Backend`;

    try {
      // Create the spreadsheet with 4 dedicated backend tabs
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
          sheets: [
            {
              properties: {
                title: 'Products_Catalog',
                gridProperties: { frozenRowCount: 1 },
              },
            },
            {
              properties: {
                title: 'Categories_Hierarchy',
                gridProperties: { frozenRowCount: 1 },
              },
            },
            {
              properties: {
                title: 'Orders_Ledger',
                gridProperties: { frozenRowCount: 1 },
              },
            },
            {
              properties: {
                title: 'Store_Settings',
                gridProperties: { frozenRowCount: 1 },
              },
            },
          ],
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

      // Build rows for all 4 sheets
      const productRows = [
        [
          'sku',
          'name',
          'category',
          'subcategory',
          'variants',
          'basePrice',
          'oldPrice',
          'badge',
          'stock',
          'available',
          'origin',
          'nutritionNote',
          'imageUrl',
          'description',
        ],
        ...products.map((p) => [
          p.sku || '',
          p.name || '',
          p.category || 'Produce',
          p.subcategory || '',
          Array.isArray(p.variants) ? p.variants.join(' | ') : 'Standard',
          p.basePrice || 'QAR 18.00',
          p.oldPrice || '',
          p.badge || '',
          String(p.stock ?? 0),
          p.available === false ? 'FALSE' : 'TRUE',
          p.origin || '',
          p.nutritionNote || '',
          p.imageUrl || '',
          p.description || '',
        ]),
      ];

      const categoryRows = [
        ['id', 'name', 'department', 'subcategories', 'active', 'imageUrl'],
        ...categories.map((c) => [
          c.id || '',
          c.name || '',
          c.department || 'Fresh & Daily Staples',
          Array.isArray(c.subcategories) ? c.subcategories.join(' | ') : '',
          c.active === false ? 'FALSE' : 'TRUE',
          c.imageUrl || '',
        ]),
      ];

      const orderRows = [
        [
          'orderNo',
          'customer',
          'phone',
          'status',
          'total',
          'address',
          'itemsCount',
          'channel',
          'deliveryFee',
          'timestamp',
        ],
        ...orders.map((o) => [
          o.orderNo || '',
          o.customer || '',
          o.phone || '',
          o.status || 'PENDING_WHATSAPP',
          o.total || '',
          o.address || '',
          String(o.itemsCount ?? 0),
          o.channel || 'WhatsApp',
          o.deliveryFee || 'FREE',
          o.timestamp || '',
        ]),
      ];

      const settingsRows = [
        ['settingKey', 'settingValue'],
        ['storeName', branding.storeName || storeName || 'Daily Essentials'],
        ['customDomain', branding.customDomain || 'store.dailyessentials.com'],
        ['whatsappNumber', branding.whatsappNumber || '+974 5000 1234'],
        ['freeDeliveryThreshold', branding.freeDeliveryThreshold || 'QAR 75.00'],
        ['orderTemplate', branding.orderTemplate || ''],
      ];

      const batchResp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: [
              { range: 'Products_Catalog!A1', values: productRows },
              { range: 'Categories_Hierarchy!A1', values: categoryRows },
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
        tabs: ['Products_Catalog', 'Categories_Hierarchy', 'Orders_Ledger', 'Store_Settings'],
        counts: {
          products: products.length,
          categories: categories.length,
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

  // 2. Push/Update store catalog, categories, orders & settings to an existing linked Google Sheet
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
      products = [],
      categories = [],
      orders = [],
      branding = {},
    } = req.body as {
      spreadsheetId?: string;
      products?: Array<{
        sku: string;
        name: string;
        category: string;
        subcategory?: string;
        variants?: string[];
        basePrice: string;
        oldPrice?: string;
        badge?: string;
        stock: number;
        available?: boolean;
        origin?: string;
        nutritionNote?: string;
        imageUrl?: string;
        description?: string;
      }>;
      categories?: Array<{
        id: string;
        name: string;
        department: string;
        subcategories: string[];
        active: boolean;
        imageUrl?: string;
      }>;
      orders?: Array<{
        orderNo: string;
        customer: string;
        phone: string;
        status: string;
        total: string;
        address: string;
        itemsCount: number;
        channel: string;
        deliveryFee: string;
        timestamp: string;
      }>;
      branding?: {
        storeName?: string;
        customDomain?: string;
        whatsappNumber?: string;
        freeDeliveryThreshold?: string;
        orderTemplate?: string;
      };
    };

    if (!spreadsheetId || !spreadsheetId.trim()) {
      res.status(400).json({ error: 'Spreadsheet ID is required.' });
      return;
    }

    try {
      // Inspect existing spreadsheet metadata first (do not assume hardcoded tab names exist)
      const metaResp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId.trim())}`,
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

      // Create any missing backend tabs among Products_Catalog, Categories_Hierarchy, Orders_Ledger, Store_Settings
      const requiredTabs = [
        'Products_Catalog',
        'Categories_Hierarchy',
        'Orders_Ledger',
        'Store_Settings',
      ];
      const missingTabs = requiredTabs.filter((t) => !existingTitles.has(t));

      // If Products_Catalog doesn't exist yet, we can write products to Products_Catalog after adding it
      if (missingTabs.length > 0) {
        await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId.trim())}:batchUpdate`,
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

      const productTabTarget = existingTitles.has('Products_Catalog')
        ? 'Products_Catalog'
        : missingTabs.includes('Products_Catalog')
          ? 'Products_Catalog'
          : firstSheetTitle;

      const productRows = [
        [
          'sku',
          'name',
          'category',
          'subcategory',
          'variants',
          'basePrice',
          'oldPrice',
          'badge',
          'stock',
          'available',
          'origin',
          'nutritionNote',
          'imageUrl',
          'description',
        ],
        ...products.map((p) => [
          p.sku || '',
          p.name || '',
          p.category || 'Produce',
          p.subcategory || '',
          Array.isArray(p.variants) ? p.variants.join(' | ') : 'Standard',
          p.basePrice || 'QAR 18.00',
          p.oldPrice || '',
          p.badge || '',
          String(p.stock ?? 0),
          p.available === false ? 'FALSE' : 'TRUE',
          p.origin || '',
          p.nutritionNote || '',
          p.imageUrl || '',
          p.description || '',
        ]),
      ];

      const categoryRows = [
        ['id', 'name', 'department', 'subcategories', 'active', 'imageUrl'],
        ...categories.map((c) => [
          c.id || '',
          c.name || '',
          c.department || 'Fresh & Daily Staples',
          Array.isArray(c.subcategories) ? c.subcategories.join(' | ') : '',
          c.active === false ? 'FALSE' : 'TRUE',
          c.imageUrl || '',
        ]),
      ];

      const orderRows = [
        [
          'orderNo',
          'customer',
          'phone',
          'status',
          'total',
          'address',
          'itemsCount',
          'channel',
          'deliveryFee',
          'timestamp',
        ],
        ...orders.map((o) => [
          o.orderNo || '',
          o.customer || '',
          o.phone || '',
          o.status || 'PENDING_WHATSAPP',
          o.total || '',
          o.address || '',
          String(o.itemsCount ?? 0),
          o.channel || 'WhatsApp',
          o.deliveryFee || 'FREE',
          o.timestamp || '',
        ]),
      ];

      const settingsRows = [
        ['settingKey', 'settingValue'],
        ['storeName', branding.storeName || 'Daily Essentials'],
        ['customDomain', branding.customDomain || 'store.dailyessentials.com'],
        ['whatsappNumber', branding.whatsappNumber || '+974 5000 1234'],
        ['freeDeliveryThreshold', branding.freeDeliveryThreshold || 'QAR 75.00'],
        ['orderTemplate', branding.orderTemplate || ''],
      ];

      const updateResp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId.trim())}/values:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: [
              { range: `${productTabTarget}!A1`, values: productRows },
              { range: 'Categories_Hierarchy!A1', values: categoryRows },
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
        spreadsheetId: spreadsheetId.trim(),
        syncedAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        counts: {
          products: products.length,
          categories: categories.length,
          orders: orders.length,
        },
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unexpected error updating Google Sheet.';
      res.status(500).json({ error: msg });
    }
  });

  // 3. Pull/Read products and categories from a linked Google Sheet via Google Sheets API v4
  app.post('/api/google-sheets/pull', async (req, res) => {
    const accessToken = extractBearerToken(req.headers.authorization);
    if (!accessToken) {
      res.status(401).json({
        error: 'Unauthorized: Please sign in with Google to read private Google Sheets via API.',
      });
      return;
    }

    const { spreadsheetId } = req.body as { spreadsheetId?: string };
    if (!spreadsheetId || !spreadsheetId.trim()) {
      res.status(400).json({ error: 'Spreadsheet ID is required.' });
      return;
    }

    try {
      // Fetch spreadsheet metadata first to discover actual tab names without hardcoding 'Sheet1'
      const metaResp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId.trim())}`,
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

      const productSheetName =
        sheetTitles.find(
          (t) =>
            t.toLowerCase() === 'products_catalog' ||
            t.toLowerCase() === 'products' ||
            t.toLowerCase() === 'catalog',
        ) || sheetTitles[0];

      const valuesResp = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId.trim())}/values/${encodeURIComponent(productSheetName)}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
      const valuesData = (await valuesResp.json()) as {
        values?: string[][];
        error?: { message?: string };
      };

      if (!valuesResp.ok || !Array.isArray(valuesData.values) || valuesData.values.length < 2) {
        res.status(400).json({
          error:
            valuesData.error?.message ||
            `Tab "${productSheetName}" has no product rows. Ensure row 1 contains column headers (sku, name, category, variants, basePrice, stock, imageUrl, description).`,
        });
        return;
      }

      const rows = valuesData.values;
      const headers = rows[0].map((h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
      const findIdx = (candidates: string[], fallback: number) => {
        const idx = headers.findIndex((h) => candidates.includes(h));
        return idx >= 0 ? idx : fallback;
      };

      const skuIdx = findIdx(['sku', 'productsku', 'code', 'id'], 0);
      const nameIdx = findIdx(['name', 'productname', 'title', 'product'], 1);
      const catIdx = findIdx(['category', 'department', 'group'], 2);
      const subIdx = headers.findIndex((h) => ['subcategory', 'sub', 'aisle'].includes(h));
      const varIdx = findIdx(['variants', 'weightvariants', 'sizes', 'weights'], 3);
      const priceIdx = findIdx(['baseprice', 'price', 'unitprice'], 4);
      const stockIdx = findIdx(['stock', 'qty', 'quantity', 'inventory'], 5);
      const imgIdx = findIdx(['imageurl', 'image', 'img', 'photourl', 'photo', 'picture'], 6);
      const descIdx = findIdx(['description', 'desc', 'details'], 7);

      const parsedProducts = rows
        .slice(1)
        .map((cols, index) => {
          const name = String(cols[nameIdx] || '').trim();
          if (!name) return null;
          const sku = String(cols[skuIdx] || `GF-IMP-${100 + index}`).trim();
          const rawVariants = String(cols[varIdx] || '500g | 1 kg').trim();
          const variants = rawVariants
            .split(/[|;,]/)
            .map((v) => v.trim())
            .filter(Boolean);
          const imageUrl = normalizeImageLink(String(cols[imgIdx] || ''));
          return {
            sku,
            name,
            category: String(cols[catIdx] || 'Produce').trim(),
            subcategory: subIdx >= 0 ? String(cols[subIdx] || '').trim() || undefined : undefined,
            variants: variants.length > 0 ? variants : ['Standard'],
            basePrice: String(cols[priceIdx] || 'QAR 18.00').trim(),
            stock: Number.parseInt(String(cols[stockIdx] || '25'), 10) || 0,
            imageUrl: imageUrl || undefined,
            description:
              String(cols[descIdx] || '').trim() ||
              `Fresh ${name} synced directly from Google Sheets tab "${productSheetName}".`,
          };
        })
        .filter(Boolean);

      res.json({
        spreadsheetId: spreadsheetId.trim(),
        spreadsheetTitle: metaData.properties?.title || 'Store Google Sheet',
        activeTab: productSheetName,
        availableTabs: sheetTitles,
        products: parsedProducts,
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
