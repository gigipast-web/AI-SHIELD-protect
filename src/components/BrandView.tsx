import { Download } from 'lucide-react';
import { BrandLogo, getLogoSvgMarkup } from './BrandLogo';

const GENERATED_LOGOS = [
  {
    id: 'primary',
    title: 'Emblème principal (fond clair)',
    description: 'Bouclier scindé marine & cobalt avec chevron central protecteur.',
    src: '/src/assets/images/logo_aishield_icon_1798225786055.jpg',
    fileName: 'ai-shield-logo-clair.jpg',
  },
  {
    id: 'dark',
    title: 'Emblème version sombre',
    description: 'Variante platine & bleu électrique sur fond obsidienne pour thèmes sombres.',
    src: '/src/assets/images/logo_aishield_dark_1798225784127.jpg',
    fileName: 'ai-shield-logo-sombre.jpg',
  },
  {
    id: 'alt',
    title: 'Variante architecturale',
    description: 'Bouclier géométrique double cadre intégrant un losange central.',
    src: '/src/assets/images/logo_aishield_mark_alt_1798225783853.jpg',
    fileName: 'ai-shield-logo-geometrique.jpg',
  },
];

function downloadSvg(svgMarkup: string, fileName: string) {
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export function BrandView() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Logos et identité visuelle AI SHIELD
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Le logo vectoriel principal est déjà actif dans la navigation et dans l’icône de l’onglet du navigateur. Téléchargez les déclinaisons ci-dessous.
        </p>
      </div>

      {/* Vector Lockups */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200/90 rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="py-10 flex items-center justify-center gap-3.5 rounded-lg bg-[#F8FAFC] border border-slate-100">
            <BrandLogo size={46} className="text-slate-900" />
            <span className="font-display text-3xl font-bold tracking-tight text-slate-900">
              AI SHIELD
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Logo horizontal · Clair</h3>
              <p className="text-xs text-slate-500 mt-0.5">Vectoriel SVG prêt pour site web et PDF</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadSvg(getLogoSvgMarkup('default'), 'ai-shield-icone-clair.svg')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Icône SVG
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadSvg(getLogoSvgMarkup('horizontal-light'), 'ai-shield-horizontal-clair.svg')
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Complet SVG
              </button>
            </div>
          </div>
        </section>

        <section className="bg-[#0B101B] border border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="py-10 flex items-center justify-center gap-3.5 rounded-lg bg-[#0F172A] border border-slate-800/80">
            <BrandLogo size={46} variant="light" />
            <span className="font-display text-3xl font-bold tracking-tight text-white">
              AI SHIELD
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Logo horizontal · Sombre</h3>
              <p className="text-xs text-slate-400 mt-0.5">Vectoriel SVG pour interfaces sombres</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadSvg(getLogoSvgMarkup('light'), 'ai-shield-icone-sombre.svg')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Icône SVG
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadSvg(getLogoSvgMarkup('horizontal-dark'), 'ai-shield-horizontal-sombre.svg')
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-500 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Complet SVG
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Generated High-Res Emblem Concepts */}
      <section className="space-y-4">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Déclinaisons haute résolution
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {GENERATED_LOGOS.map((item) => (
            <div
              key={item.id}
              className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col justify-between"
            >
              <div className="aspect-square overflow-hidden bg-slate-100 dark:bg-slate-900">
                <img
                  src={item.src}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                    {item.description}
                  </p>
                </div>
                <a
                  href={item.src}
                  download={item.fileName}
                  className="inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                  aria-label={`Télécharger ${item.title}`}
                >
                  <Download className="w-4 h-4" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Brand Colors */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Palette officielle de la marque
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { name: 'Bleu nuit', hex: '#0F172A', bg: 'bg-[#0F172A]' },
            { name: 'Cobalt sécurité', hex: '#2563EB', bg: 'bg-[#2563EB]' },
            { name: 'Obsidienne', hex: '#0B101B', bg: 'bg-[#0B101B]' },
            { name: 'Albâtre clair', hex: '#F6F8FB', bg: 'bg-[#F6F8FB] border border-slate-200' },
          ].map((c) => (
            <div key={c.hex} className="space-y-1.5">
              <div className={`h-14 rounded-lg ${c.bg}`} />
              <p className="text-xs font-medium text-slate-900 dark:text-slate-100">{c.name}</p>
              <p className="font-mono text-xs text-slate-500 dark:text-slate-400">{c.hex}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
