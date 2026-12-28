import logoMark from '../assets/logo-mark.png';

export const BRAND_SHORT = 'RAIS';
export const BRAND_NAME = 'Retail AI Intelligence System';

interface BrandProps {
  size?: 'sm' | 'lg';
  /** Show only the logo, e.g. in the collapsed sidebar. */
  markOnly?: boolean;
}

export default function Brand({ size = 'sm', markOnly = false }: BrandProps) {
  const large = size === 'lg';
  return (
    <div className={`flex items-center min-w-0 ${large ? 'gap-3' : 'gap-2.5'}`}>
      <img
        src={logoMark}
        alt={markOnly ? BRAND_SHORT : ''}
        className={`flex-shrink-0 object-contain ${large ? 'w-12 h-12' : 'w-8 h-8'}`}
      />
      {!markOnly && (
        <div className="min-w-0">
          <div className={`font-700 text-slate-900 leading-none ${large ? 'text-xl' : 'text-sm'}`}>{BRAND_SHORT}</div>
          <div className={`text-slate-500 leading-tight ${large ? 'text-sm mt-1' : 'text-xs mt-0.5'}`}>{BRAND_NAME}</div>
        </div>
      )}
    </div>
  );
}
