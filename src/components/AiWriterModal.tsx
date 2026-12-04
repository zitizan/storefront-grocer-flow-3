import { useState } from 'react';
import { useAppState } from '../context/AppStateContext';

export function AiWriterModal() {
  const { products, updateProduct, showToast } = useAppState();
  const [open, setOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id ?? '');
  const [language, setLanguage] = useState<'English' | 'Arabic' | 'Spanish'>('English');
  const [creativity, setCreativity] = useState<'Medium' | 'High'>('Medium');
  const [draft, setDraft] = useState(
    products[0]?.description ??
      'Hand-picked Organic Hass Avocados, rich in creamy flavor and delivered fresh in 500g, 1 kg, or 2 kg packs.',
  );
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedProduct = products.find((p) => p.id === selectedProductId) ?? products[0];

  const handleProductChange = (id: string) => {
    setSelectedProductId(id);
    const match = products.find((p) => p.id === id);
    if (match) {
      setDraft(match.description);
    }
    setErrorMsg(null);
  };

  const handleGenerate = async () => {
    if (!selectedProduct) return;
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/ai-writer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productName: selectedProduct.name,
          category: selectedProduct.category,
          variants: selectedProduct.variants,
          language,
          creativity,
        }),
      });
      const data = (await res.json()) as { copy?: string; error?: string };
      if (!res.ok || !data.copy) {
        setErrorMsg(data.error || 'Unable to generate product copy right now.');
        return;
      }
      setDraft(data.copy);
    } catch {
      setErrorMsg('Network error reaching AI Writer service.');
    } finally {
      setGenerating(false);
    }
  };

  const handleUseContent = () => {
    if (!selectedProduct) return;
    updateProduct({ ...selectedProduct, description: draft });
    showToast(`Inserted AI copy into ${selectedProduct.name}`);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="fixed bottom-6 left-6 z-40 inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change shadow-md whitespace-nowrap shrink-0"
      >
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          auto_awesome
        </span>
        <span className="font-label text-label-lg">AI Writer</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Built-In AI Writer"
          className="fixed bottom-20 left-6 z-50 w-96 max-w-[calc(100vw-3rem)] bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl"
        >
          <header className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-xs">
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg"
                aria-hidden="true"
              >
                auto_awesome
              </span>
              <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                Built-In AI Writer
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI Writer"
              className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                close
              </span>
            </button>
          </header>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Target Product
            </span>
            <select
              value={selectedProduct?.id ?? ''}
              onChange={(e) => handleProductChange(e.target.value)}
              className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Language
              </span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'English' | 'Arabic' | 'Spanish')}
                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
              >
                <option value="English">English</option>
                <option value="Arabic">Arabic</option>
                <option value="Spanish">Spanish</option>
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Creativity
              </span>
              <select
                value={creativity}
                onChange={(e) => setCreativity(e.target.value as 'Medium' | 'High')}
                className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
              >
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </label>
          </div>

          <textarea
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body text-body-md"
          />

          {errorMsg && (
            <p role="alert" className="font-label text-label-md text-light-error dark:text-dark-error">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-between gap-gutter-sm">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || !selectedProduct}
              className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-label text-label-md disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {generating ? 'Generating...' : 'Generate Copy'}
            </button>
            <button
              type="button"
              onClick={handleUseContent}
              disabled={!selectedProduct}
              className="px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Use This Content
            </button>
          </div>
        </div>
      )}
    </>
  );
}
