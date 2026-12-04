import React, { useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { useAppState } from '../context/AppStateContext';
import { BANNER_PRODUCE_URL } from '../data/initialData';

export type StudioTab = 'maps' | 'image' | 'chat';

export type GeminiChatModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-neon'
  | 'gemini-4-carbon';

interface ChatTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
  model: GeminiChatModelId;
  timestamp: string;
}

interface GroundedPlaceLink {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets: Array<{ text: string; uri?: string; author?: string }>;
}

const CHAT_MODEL_OPTIONS: Array<{
  id: GeminiChatModelId;
  label: string;
  badge: string;
  description: string;
}> = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (General)',
    badge: 'GENERAL',
    description: 'Balanced speed and intelligence for general storefront & catalog tasks.',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite (Fast)',
    badge: 'FAST',
    description: 'Ultra-low latency responses for quick grocery lookups and instant Q&A.',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon (Complex Interactive)',
    badge: 'COMPLEX',
    description: 'Advanced multi-step interactive planning, recipe bundling & merchandising.',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon (Deep Reasoning)',
    badge: 'DEEP REASONING',
    description: 'Deep reasoning for supply-chain optimization, margin analysis & strategy.',
  },
];

const CHAT_ROLE_PRESETS: Array<{
  id: string;
  title: string;
  instruction: string;
}> = [
  {
    id: 'concierge',
    title: 'Grocery & Recipe Concierge',
    instruction:
      'You are the Daily Essentials Grocery & Culinary Concierge in Doha, Qatar. Recommend fresh organic produce, dairy, and bakery pairings, suggest family recipes, and help customers build balanced WhatsApp grocery baskets in QAR.',
  },
  {
    id: 'merchant_strategist',
    title: 'Merchant Pricing & Catalog Strategist',
    instruction:
      'You are a Senior Grocery SaaS Merchandising & Pricing Strategist. Help the store merchant optimize category hierarchies, weight variants, promotional bundles, and WhatsApp conversion rates.',
  },
  {
    id: 'logistics_planner',
    title: 'Cold-Chain & Delivery Planner',
    instruction:
      'You are a Hyperlocal Cold-Chain & Delivery Operations Specialist. Advise on QNAS zone dispatch windows, perishable inventory rotation, and express 30-minute grocery fulfillment.',
  },
];

const ASPECT_RATIOS = ['1:1', '4:3', '3:4', '16:9', '9:16', '4:1', '1:4'] as const;
const IMAGE_SIZES = ['1K', '2K', '4K'] as const;

function SelectedCoordinateMarker({
  position,
  onSelect,
  infoOpen,
  onCloseInfo,
}: {
  position: { lat: number; lng: number };
  onSelect: () => void;
  infoOpen: boolean;
  onCloseInfo: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        onClick={onSelect}
        title="Active Delivery & Grounding Coordinate Pin"
      >
        <Pin background="#006E0E" borderColor="#004606" glyphColor="#FFFFFF" scale={1.15} />
      </AdvancedMarker>
      {infoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={240} onCloseClick={onCloseInfo}>
          <div className="text-xs text-slate-900 space-y-1 p-0.5">
            <p className="font-bold">Selected Map Coordinate</p>
            <p className="font-mono text-[11px]">
              Lat: {position.lat.toFixed(5)}, Lng: {position.lng.toFixed(5)}
            </p>
            <p className="text-[11px] text-slate-600">
              Used as the anchor coordinate for live Google Maps Grounding queries.
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function GeminiMapsStudio({
  initialTab = 'maps',
  compact = false,
  className = '',
  onApplyGeneratedImage,
}: {
  initialTab?: StudioTab;
  compact?: boolean;
  className?: string;
  onApplyGeneratedImage?: (imageUrl: string, prompt: string) => void;
}) {
  const { products, updateProduct, showToast } = useAppState();
  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);

  // ============================================================================
  // 1 & 3. Google Maps Platform + Maps Grounding (gemini-4-hydrogen + googleMaps)
  // ============================================================================
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  const hasMapsApiKey = Boolean(mapsApiKey && mapsApiKey !== 'MY_GOOGLE_MAPS_API_KEY');

  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lng: number }>({
    lat: 25.2854,
    lng: 51.531,
  });
  const [markerInfoOpen, setMarkerInfoOpen] = useState<boolean>(true);
  const [groundingQuery, setGroundingQuery] = useState<string>(
    'What organic grocery markets, fresh bakeries, or specialty food stores are nearby?',
  );
  const [groundingLoading, setGroundingLoading] = useState<boolean>(false);
  const [groundingAnswer, setGroundingAnswer] = useState<string>('');
  const [groundedPlaces, setGroundedPlaces] = useState<GroundedPlaceLink[]>([]);
  const [groundingError, setGroundingError] = useState<string | null>(null);

  const handleUseMyGeolocation = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        };
        setSelectedCoords(next);
        setMarkerInfoOpen(true);
        showToast(`Updated coordinates to ${next.lat}, ${next.lng}`);
      },
      () => {
        showToast('Could not read browser GPS location. Using current map coordinates.');
      },
    );
  };

  const handleRunMapsGrounding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groundingQuery.trim()) return;
    setGroundingLoading(true);
    setGroundingError(null);

    try {
      const response = await fetch('/api/gemini/maps-grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: groundingQuery.trim(),
          latitude: selectedCoords.lat,
          longitude: selectedCoords.lng,
        }),
      });
      const data = (await response.json()) as {
        answer?: string;
        places?: GroundedPlaceLink[];
        error?: string;
      };
      if (!response.ok || data.error) {
        setGroundingError(data.error || 'Unable to fetch grounded Google Maps data.');
      } else {
        setGroundingAnswer(data.answer || '');
        setGroundedPlaces(Array.isArray(data.places) ? data.places : []);
      }
    } catch (err: unknown) {
      setGroundingError(
        err instanceof Error ? err.message : 'Network error querying Google Maps Grounding.',
      );
    } finally {
      setGroundingLoading(false);
    }
  };

  // ============================================================================
  // 2. Create & Edit Images (gemini-nano-banana-2.1)
  // ============================================================================
  const [imageMode, setImageMode] = useState<'create' | 'edit'>('create');
  const [imagePrompt, setImagePrompt] = useState<string>(
    'A studio-lit artisan wicker basket filled with organic Hass avocados, heirloom tomatoes, and fresh sourdough bread on a marble counter',
  );
  const [aspectRatio, setAspectRatio] = useState<string>('1:1');
  const [imageSize, setImageSize] = useState<string>('1K');
  const [sourceImageDataUrl, setSourceImageDataUrl] = useState<string>('');
  const [sourceImageMime, setSourceImageMime] = useState<string>('image/png');
  const [selectedProductIdToApply, setSelectedProductIdToApply] = useState<string>(
    () => products[0]?.id || '',
  );
  const [imageGenerating, setImageGenerating] = useState<boolean>(false);
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [generatedImageNotes, setGeneratedImageNotes] = useState<string>('');
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleUploadSourceImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSourceImageDataUrl(reader.result);
        setSourceImageMime(file.type || 'image/png');
        setImageMode('edit');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLoadCatalogProductForEdit = async (imageUrl: string) => {
    try {
      const resp = await fetch(imageUrl);
      const blob = await resp.blob();
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setSourceImageDataUrl(reader.result);
          setSourceImageMime(blob.type || 'image/jpeg');
          setImageMode('edit');
          showToast('Loaded product image for editing with gemini-nano-banana-2.1');
        }
      };
      reader.readAsDataURL(blob);
    } catch {
      showToast('Please upload a local image file to edit.');
    }
  };

  const handleRunImageStudio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imagePrompt.trim()) return;
    if (imageMode === 'edit' && !sourceImageDataUrl) {
      setImageError('Please upload or select a source image to edit, or switch to Create Image.');
      return;
    }

    setImageGenerating(true);
    setImageError(null);

    try {
      const response = await fetch('/api/gemini/image-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: imagePrompt.trim(),
          sourceImageBase64: imageMode === 'edit' ? sourceImageDataUrl : undefined,
          sourceImageMimeType: imageMode === 'edit' ? sourceImageMime : undefined,
          aspectRatio,
          imageSize,
        }),
      });
      const data = (await response.json()) as {
        imageUrl?: string;
        text?: string;
        error?: string;
      };
      if (!response.ok || data.error || !data.imageUrl) {
        setImageError(
          data.error ||
            'Failed to generate image with gemini-nano-banana-2.1. Ensure a billing-enabled API key is selected in Settings > Secrets.',
        );
      } else {
        setGeneratedImageUrl(data.imageUrl);
        setGeneratedImageNotes(data.text || '');
        showToast('Image generated with gemini-nano-banana-2.1');
      }
    } catch (err: unknown) {
      setImageError(
        err instanceof Error ? err.message : 'Network error calling gemini-nano-banana-2.1.',
      );
    } finally {
      setImageGenerating(false);
    }
  };

  const handleApplyImageToCatalogProduct = () => {
    if (!generatedImageUrl) return;
    if (onApplyGeneratedImage) {
      onApplyGeneratedImage(generatedImageUrl, imagePrompt);
      return;
    }
    const targetProduct = products.find((p) => p.id === selectedProductIdToApply);
    if (!targetProduct) return;
    updateProduct({
      ...targetProduct,
      imageUrl: generatedImageUrl,
    });
    showToast(`Applied generated image to "${targetProduct.name}"`);
  };

  // ============================================================================
  // 4. Multi-Turn Gemini Chatbot (gemini-4-carbon, gemini-4-neon, gemini-4-hydrogen, gemini-3.1-flash-lite)
  // ============================================================================
  const [selectedChatModel, setSelectedChatModel] =
    useState<GeminiChatModelId>('gemini-4-hydrogen');
  const [selectedRolePresetId, setSelectedRolePresetId] = useState<string>('concierge');
  const [systemInstructionInput, setSystemInstructionInput] = useState<string>(
    CHAT_ROLE_PRESETS[0].instruction,
  );
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([
    {
      id: 'welcome-1',
      role: 'model',
      text: 'Welcome! I am your multi-turn Gemini assistant. Choose a model tier (Hydrogen for general tasks, 3.1 Flash Lite for fast answers, Neon for complex interactive tasks, or Carbon for deep reasoning) and ask me anything about your grocery basket, recipes, or catalog operations.',
      model: 'gemini-4-hydrogen',
      timestamp: 'Just now',
    },
  ]);
  const [chatInput, setChatInput] = useState<string>('');
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const handleSelectRolePreset = (presetId: string) => {
    setSelectedRolePresetId(presetId);
    const found = CHAT_ROLE_PRESETS.find((r) => r.id === presetId);
    if (found) {
      setSystemInstructionInput(found.instruction);
    }
  };

  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMsg = chatInput.trim();
    if (!cleanMsg || chatLoading) return;

    const userTurn: ChatTurn = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: cleanMsg,
      model: selectedChatModel,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const priorTurns = chatHistory.filter((t) => t.id !== 'welcome-1');
    setChatHistory((prev) => [...prev, userTurn]);
    setChatInput('');
    setChatLoading(true);
    setChatError(null);

    try {
      const response = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: cleanMsg,
          model: selectedChatModel,
          systemInstruction: systemInstructionInput,
          history: priorTurns.map((t) => ({ role: t.role, text: t.text })),
        }),
      });
      const data = (await response.json()) as {
        reply?: string;
        model?: GeminiChatModelId;
        error?: string;
      };
      if (!response.ok || data.error || !data.reply) {
        setChatError(
          data.error ||
            `Unable to reach ${selectedChatModel}. Verify your API key in Settings > Secrets.`,
        );
      } else {
        const modelTurn: ChatTurn = {
          id: `model-${Date.now()}`,
          role: 'model',
          text: data.reply,
          model: data.model || selectedChatModel,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setChatHistory((prev) => [...prev, modelTurn]);
        window.setTimeout(() => {
          chatScrollRef.current?.scrollTo({
            top: chatScrollRef.current.scrollHeight,
            behavior: 'smooth',
          });
        }, 50);
      }
    } catch (err: unknown) {
      setChatError(err instanceof Error ? err.message : 'Network error sending chat message.');
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <section
      aria-label="Google Maps & Gemini AI Workspace"
      className={`rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant ${
        compact ? 'p-4' : 'p-gutter-lg'
      } flex flex-col gap-gutter-md shadow-xs ${className}`.trim()}
    >
      {/* Top Bar & 3-Feature Navigation Pills */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 pb-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className="material-symbols-outlined text-light-primary dark:text-dark-primary text-[22px]"
              aria-hidden="true"
            >
              auto_awesome
            </span>
            <h3 className="font-headline font-bold text-[17px] text-light-on-surface dark:text-dark-on-surface">
              Google Maps Platform, Maps Grounding, Nano Banana 2.1 Image Studio &amp; Gemini Chat
            </h3>
          </div>
          <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Explore interactive Google Maps with live Maps Grounding (`gemini-4-hydrogen`), create or edit product imagery (`gemini-nano-banana-2.1`), and chat with multi-turn Gemini models.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'maps'}
            onClick={() => setActiveTab('maps')}
            className={`px-3 py-1.5 rounded-lg font-label text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'maps'
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-low dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant/60'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              map
            </span>
            <span>Google Maps &amp; Grounding</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'image'}
            onClick={() => setActiveTab('image')}
            className={`px-3 py-1.5 rounded-lg font-label text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'image'
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-low dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant/60'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              image_edit_auto
            </span>
            <span>Create &amp; Edit Images (2.1)</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'chat'}
            onClick={() => setActiveTab('chat')}
            className={`px-3 py-1.5 rounded-lg font-label text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'chat'
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-low dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant/60'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              forum
            </span>
            <span>Multi-Turn Gemini Chatbot</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          TAB 1: GOOGLE MAPS PLATFORM (@vis.gl/react-google-maps) + MAPS GROUNDING
         ===================================================================== */}
      {activeTab === 'maps' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Interactive Google Map Canvas */}
          <div className="lg:col-span-6 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h4 className="font-headline font-bold text-[14px] text-light-on-surface dark:text-dark-on-surface">
                  Interactive Google Maps Platform View
                </h4>
                <p className="text-[11px] text-light-on-surface-variant">
                  Click anywhere on the map to move the coordinate pin for delivery or Maps Grounding search.
                </p>
              </div>
              <button
                type="button"
                onClick={handleUseMyGeolocation}
                className="px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low dark:bg-dark-surface text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-light-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  my_location
                </span>
                <span>Use My GPS</span>
              </button>
            </div>

            <div className="w-full h-[340px] rounded-xl overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface relative">
              {hasMapsApiKey ? (
                <APIProvider apiKey={mapsApiKey} libraries={['marker']}>
                  <GoogleMap
                    mapId="DEMO_MAP_ID"
                    defaultZoom={13}
                    defaultCenter={selectedCoords}
                    gestureHandling="greedy"
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                    onClick={(ev) => {
                      const latLng = ev.detail?.latLng;
                      if (latLng) {
                        setSelectedCoords({
                          lat: Number(latLng.lat.toFixed(5)),
                          lng: Number(latLng.lng.toFixed(5)),
                        });
                        setMarkerInfoOpen(true);
                      }
                    }}
                    className="w-full h-full"
                  >
                    <SelectedCoordinateMarker
                      position={selectedCoords}
                      onSelect={() => setMarkerInfoOpen(true)}
                      infoOpen={markerInfoOpen}
                      onCloseInfo={() => setMarkerInfoOpen(false)}
                    />
                  </GoogleMap>
                </APIProvider>
              ) : (
                <div className="w-full h-full p-6 flex flex-col items-center justify-center text-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center">
                    <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                      location_on
                    </span>
                  </div>
                  <div className="max-w-md space-y-1">
                    <p className="font-headline font-bold text-[14px] text-light-on-surface dark:text-dark-on-surface">
                      Google Maps Platform SDK Ready (`@vis.gl/react-google-maps`)
                    </p>
                    <p className="text-[12px] text-light-on-surface-variant">
                      Active Anchor Coordinates: Lat {selectedCoords.lat.toFixed(4)}, Lng{' '}
                      {selectedCoords.lng.toFixed(4)}. Connect your Maps API key in the Google Maps
                      Settings Panel to render live interactive vector tiles, or use the Google Maps
                      Grounding Explorer on the right right away.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 w-full max-w-xs pt-1">
                    <label className="flex flex-col text-left text-[11px]">
                      <span className="font-mono text-light-on-surface-variant">Latitude</span>
                      <input
                        type="number"
                        step="0.001"
                        value={selectedCoords.lat}
                        onChange={(e) =>
                          setSelectedCoords((prev) => ({
                            ...prev,
                            lat: Number(e.target.value) || 0,
                          }))
                        }
                        aria-label="Anchor Latitude"
                        className="mt-0.5 px-2 py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface-container font-mono text-[12px]"
                      />
                    </label>
                    <label className="flex flex-col text-left text-[11px]">
                      <span className="font-mono text-light-on-surface-variant">Longitude</span>
                      <input
                        type="number"
                        step="0.001"
                        value={selectedCoords.lng}
                        onChange={(e) =>
                          setSelectedCoords((prev) => ({
                            ...prev,
                            lng: Number(e.target.value) || 0,
                          }))
                        }
                        aria-label="Anchor Longitude"
                        className="mt-0.5 px-2 py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface-container font-mono text-[12px]"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Google Maps Grounding Explorer (gemini-4-hydrogen + googleMaps tool) */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <div>
              <div className="flex items-center gap-1.5">
                <h4 className="font-headline font-bold text-[14px] text-light-on-surface dark:text-dark-on-surface">
                  Google Maps Grounding Explorer
                </h4>
                <span className="px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-mono text-[10px] font-semibold">
                  gemini-4-hydrogen + googleMaps
                </span>
              </div>
              <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                Queries up-to-date Google Maps place data grounded at ({selectedCoords.lat.toFixed(4)},{' '}
                {selectedCoords.lng.toFixed(4)}) and extracts verified Google Maps URIs and review snippets.
              </p>
            </div>

            <form onSubmit={handleRunMapsGrounding} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={groundingQuery}
                onChange={(e) => setGroundingQuery(e.target.value)}
                placeholder="Ask about places, markets, or delivery landmarks nearby..."
                aria-label="Google Maps Grounding query"
                className="flex-1 px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-[13px]"
              />
              <button
                type="submit"
                disabled={groundingLoading}
                className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-[12px] font-semibold disabled:opacity-60 shrink-0 cursor-pointer"
              >
                {groundingLoading ? 'Searching Maps...' : 'Search with Maps Grounding'}
              </button>
            </form>

            {groundingError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-light-error-container/50 text-light-error text-[12px]"
              >
                {groundingError}
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface border border-light-outline-variant/60 dark:border-dark-outline-variant/60 min-h-[220px] max-h-[280px] overflow-y-auto space-y-3">
              {groundingAnswer ? (
                <>
                  <div className="text-[13px] text-light-on-surface dark:text-dark-on-surface whitespace-pre-wrap leading-relaxed">
                    {groundingAnswer}
                  </div>

                  {groundedPlaces.length > 0 && (
                    <div className="pt-2 border-t border-light-outline-variant/40 space-y-2">
                      <span className="font-mono text-[11px] font-semibold uppercase text-light-primary dark:text-dark-primary">
                        Verified Google Maps Places &amp; Review Links ({groundedPlaces.length})
                      </span>
                      <ul className="space-y-2">
                        {groundedPlaces.map((place, idx) => (
                          <li
                            key={`${place.uri}-${idx}`}
                            className="p-2.5 rounded-lg bg-light-surface dark:bg-dark-surface-container border border-light-outline-variant/50 space-y-1"
                          >
                            <a
                              href={place.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-headline font-semibold text-[13px] text-light-primary dark:text-dark-primary underline inline-flex items-center gap-1"
                            >
                              <span>{place.title}</span>
                              <span
                                className="material-symbols-outlined text-[14px]"
                                aria-hidden="true"
                              >
                                open_in_new
                              </span>
                            </a>
                            {place.reviewSnippets.length > 0 && (
                              <div className="space-y-1 pt-1">
                                {place.reviewSnippets.map((snip, sIdx) => (
                                  <div
                                    key={sIdx}
                                    className="text-[11px] text-light-on-surface-variant pl-2 border-l-2 border-light-primary/40"
                                  >
                                    <span>&ldquo;{snip.text}&rdquo;</span>
                                    {snip.uri && (
                                      <a
                                        href={snip.uri}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="ml-1.5 underline text-light-primary"
                                      >
                                        View Review
                                      </a>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center py-8 text-light-on-surface-variant text-[12px]">
                  <span
                    className="material-symbols-outlined text-[28px] text-light-primary mb-1"
                    aria-hidden="true"
                  >
                    travel_explore
                  </span>
                  <p>
                    Click <strong>Search with Maps Grounding</strong> to query live Google Maps data
                    using <code>gemini-4-hydrogen</code> with the <code>googleMaps</code> tool.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: CREATE & EDIT IMAGES (gemini-nano-banana-2.1)
         ===================================================================== */}
      {activeTab === 'image' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <form onSubmit={handleRunImageStudio} className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <h4 className="font-headline font-bold text-[14px]">
                  Nano Banana 2.1 Image Creator &amp; Editor
                </h4>
                <span className="px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-mono text-[10px] font-semibold">
                  gemini-nano-banana-2.1
                </span>
              </div>

              <div className="inline-flex rounded-lg border border-light-outline-variant overflow-hidden text-[12px] font-semibold">
                <button
                  type="button"
                  onClick={() => setImageMode('create')}
                  className={`px-3 py-1 cursor-pointer ${
                    imageMode === 'create'
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface dark:bg-dark-surface'
                  }`}
                >
                  Create Image
                </button>
                <button
                  type="button"
                  onClick={() => setImageMode('edit')}
                  className={`px-3 py-1 cursor-pointer ${
                    imageMode === 'edit'
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface dark:bg-dark-surface'
                  }`}
                >
                  Edit Image
                </button>
              </div>
            </div>

            {imageMode === 'edit' && (
              <div className="p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface border border-light-outline-variant/60 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-label text-[12px] font-semibold">
                    Source Image to Edit
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleUploadSourceImage}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface-container text-[11px] font-semibold cursor-pointer"
                    >
                      Upload Image File
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadCatalogProductForEdit(BANNER_PRODUCE_URL)}
                      className="px-2.5 py-1 rounded border border-light-primary/50 text-light-primary text-[11px] font-semibold cursor-pointer"
                    >
                      Use Sample Produce Photo
                    </button>
                  </div>
                </div>
                {sourceImageDataUrl ? (
                  <div className="flex items-center gap-2.5">
                    <img
                      src={sourceImageDataUrl}
                      alt="Source for editing"
                      className="w-14 h-14 rounded-lg object-cover border border-light-outline-variant"
                    />
                    <div className="text-[11px] text-light-on-surface-variant flex-1">
                      Source image loaded ({sourceImageMime}). Describe the edits you want below.
                    </div>
                    <button
                      type="button"
                      onClick={() => setSourceImageDataUrl('')}
                      className="text-[11px] text-light-error underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-light-on-surface-variant">
                    Upload an image or click &ldquo;Use Sample Produce Photo&rdquo; to edit an existing image with a text prompt.
                  </p>
                )}
              </div>
            )}

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-semibold">
                {imageMode === 'create'
                  ? 'Text Prompt to Create Image *'
                  : 'Text Prompt with Edit Instructions *'}
              </span>
              <textarea
                rows={3}
                required
                value={imagePrompt}
                onChange={(e) => setImagePrompt(e.target.value)}
                placeholder={
                  imageMode === 'create'
                    ? 'Describe the product photo or promotional banner to generate...'
                    : 'e.g., Add fresh water droplets, golden morning light, and a wooden price tag...'
                }
                aria-label="Nano Banana 2.1 Image Prompt"
                className="p-2.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-[13px]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] text-light-on-surface-variant">
                  Aspect Ratio
                </span>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value)}
                  aria-label="Image Aspect Ratio"
                  className="px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-[12px]"
                >
                  {ASPECT_RATIOS.map((ar) => (
                    <option key={ar} value={ar}>
                      {ar}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] text-light-on-surface-variant">
                  Resolution Size
                </span>
                <select
                  value={imageSize}
                  onChange={(e) => setImageSize(e.target.value)}
                  aria-label="Image Resolution Size"
                  className="px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-[12px]"
                >
                  {IMAGE_SIZES.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {imageError && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-light-error-container/50 text-light-error text-[12px]"
              >
                {imageError}
              </div>
            )}

            <button
              type="submit"
              disabled={imageGenerating}
              className="w-full py-2.5 rounded-lg bg-light-primary text-light-on-primary font-headline font-bold text-[13px] disabled:opacity-60 cursor-pointer"
            >
              {imageGenerating
                ? 'Running gemini-nano-banana-2.1...'
                : imageMode === 'create'
                  ? 'Generate Image with gemini-nano-banana-2.1'
                  : 'Edit Image with gemini-nano-banana-2.1'}
            </button>
          </form>

          {/* Generated / Edited Image Preview & Apply to Catalog */}
          <div className="lg:col-span-6 p-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface border border-light-outline-variant/60 min-h-[280px] flex flex-col justify-between gap-3">
            {generatedImageUrl ? (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold text-light-primary">
                      OUTPUT • gemini-nano-banana-2.1 ({aspectRatio} · {imageSize})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSourceImageDataUrl(generatedImageUrl);
                        setImageMode('edit');
                        showToast('Loaded generated image as source for further editing');
                      }}
                      className="text-[11px] font-semibold text-light-primary underline cursor-pointer"
                    >
                      Edit This Image Further
                    </button>
                  </div>
                  <div className="w-full max-h-[260px] rounded-lg overflow-hidden bg-black/5 flex items-center justify-center border border-light-outline-variant/40">
                    <img
                      src={generatedImageUrl}
                      alt={imagePrompt}
                      className="max-h-[250px] w-auto object-contain"
                    />
                  </div>
                  {generatedImageNotes && (
                    <p className="text-[11px] text-light-on-surface-variant">
                      {generatedImageNotes}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-light-outline-variant/40 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  {products.length > 0 && !onApplyGeneratedImage && (
                    <select
                      value={selectedProductIdToApply}
                      onChange={(e) => setSelectedProductIdToApply(e.target.value)}
                      aria-label="Select product to apply generated image"
                      className="flex-1 px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface dark:bg-dark-surface-container text-[12px]"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          Apply to: {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={handleApplyImageToCatalogProduct}
                    className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-[12px] font-semibold cursor-pointer"
                  >
                    Apply to Product
                  </button>
                </div>
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 text-light-on-surface-variant text-[12px]">
                <span
                  className="material-symbols-outlined text-[32px] text-light-primary mb-1.5"
                  aria-hidden="true"
                >
                  add_photo_alternate
                </span>
                <p className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Create or Edit Product Photos with Nano Banana 2.1
                </p>
                <p className="max-w-sm mt-1">
                  Enter a text prompt on the left to generate a new high-resolution grocery image or
                  upload an existing photo to edit it with natural-language instructions.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: MULTI-TURN GEMINI CHATBOT (Carbon, Neon, Hydrogen, 3.1 Flash Lite)
         ===================================================================== */}
      {activeTab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Configuration Column: Model Tier & Role System Instruction */}
          <div className="lg:col-span-5 space-y-3">
            <div className="space-y-1.5">
              <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                1. Select Gemini Model by Task Complexity
              </span>
              <div className="grid grid-cols-1 gap-1.5">
                {CHAT_MODEL_OPTIONS.map((m) => {
                  const isSelected = selectedChatModel === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedChatModel(m.id)}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-light-primary bg-light-primary-container/25'
                          : 'border-light-outline-variant/60 bg-light-surface dark:bg-dark-surface hover:bg-light-surface-container-low'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-headline font-bold text-[12px] text-light-on-surface dark:text-dark-on-surface">
                          {m.label}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-light-secondary-container text-light-on-secondary-container font-mono text-[10px] font-semibold">
                          {m.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                        {m.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                2. Chatbot Role &amp; System Instruction
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CHAT_ROLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectRolePreset(preset.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                      selectedRolePresetId === preset.id
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-light-surface-container-low dark:bg-dark-surface border border-light-outline-variant/60'
                    }`}
                  >
                    {preset.title}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={systemInstructionInput}
                onChange={(e) => setSystemInstructionInput(e.target.value)}
                aria-label="Chatbot System Instruction"
                className="w-full p-2 rounded-lg border border-light-outline-variant bg-light-surface dark:bg-dark-surface text-[11px] text-light-on-surface dark:text-dark-on-surface"
              />
            </div>
          </div>

          {/* Right Column: Scrollable Multi-Turn Conversation Thread */}
          <div className="lg:col-span-7 flex flex-col rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface overflow-hidden">
            <div className="px-3.5 py-2.5 bg-light-surface dark:bg-dark-surface-container border-b border-light-outline-variant/50 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="font-headline font-bold text-[13px]">
                  Multi-Turn Gemini Conversation Thread
                </span>
                <span className="font-mono text-[11px] text-light-primary">
                  ({selectedChatModel})
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setChatHistory([
                    {
                      id: 'welcome-1',
                      role: 'model',
                      text: 'Conversation history cleared. How can I help you today?',
                      model: selectedChatModel,
                      timestamp: 'Just now',
                    },
                  ])
                }
                className="text-[11px] text-light-on-surface-variant hover:text-light-error cursor-pointer"
              >
                Reset Thread
              </button>
            </div>

            <div
              ref={chatScrollRef}
              aria-label="Chat conversation messages"
              className="h-[310px] overflow-y-auto p-3.5 space-y-3"
            >
              {chatHistory.map((turn) => (
                <div
                  key={turn.id}
                  className={`flex flex-col ${
                    turn.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                      turn.role === 'user'
                        ? 'bg-light-primary text-light-on-primary rounded-br-xs'
                        : 'bg-light-surface dark:bg-dark-surface-container border border-light-outline-variant/50 text-light-on-surface dark:text-dark-on-surface rounded-bl-xs'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{turn.text}</p>
                  </div>
                  <span className="text-[10px] font-mono text-light-on-surface-variant mt-1 px-1">
                    {turn.role === 'user' ? 'You' : turn.model} • {turn.timestamp}
                  </span>
                </div>
              ))}
              {chatLoading && (
                <div className="flex items-center gap-2 text-[12px] text-light-on-surface-variant font-mono">
                  <span className="w-2 h-2 rounded-full bg-light-primary animate-ping" />
                  <span>{selectedChatModel} is thinking...</span>
                </div>
              )}
            </div>

            {chatError && (
              <div
                role="alert"
                className="mx-3.5 mb-2 p-2 rounded bg-light-error-container/50 text-light-error text-[11px]"
              >
                {chatError}
              </div>
            )}

            <form
              onSubmit={handleSendChatMessage}
              className="p-2.5 bg-light-surface dark:bg-dark-surface-container border-t border-light-outline-variant/50 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={`Message ${selectedChatModel}...`}
                aria-label="Chat message input"
                className="flex-1 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-low dark:bg-dark-surface text-[13px]"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-[12px] font-semibold disabled:opacity-50 cursor-pointer"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
