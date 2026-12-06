export const GROUP_BADGE_STYLE: Record<string, string> = {
  NF: 'text-[#2F5B4F] bg-[#DCE8E1] border-[#B6CDBE]',
  NT: 'text-[#44546A] bg-[#DCE3EC] border-[#BAC6D6]',
  SJ: 'text-[#73562B] bg-[#ECE2CE] border-[#D4C29E]',
  SP: 'text-[#7E4936] bg-[#EFE0D7] border-[#D7BCAD]',
};

export const UNDER_SHEET_TINT: Record<string, string> = {
  NF: '#BDCEBA',
  NT: '#BBC6D6',
  SJ: '#D8C7A6',
  SP: '#DABEA6',
};

const CARD_TILTS = ['-0.65deg', '0.55deg', '-0.4deg', '0.65deg', '-0.5deg', '0.45deg'] as const;

export function getCardTilt(index: number): string {
  return CARD_TILTS[Math.abs(index) % CARD_TILTS.length];
}

export function getMbtiGroup(mbti?: string, explicitGroup?: string): string {
  if (explicitGroup && GROUP_BADGE_STYLE[explicitGroup]) return explicitGroup;
  const code = (mbti || '').toUpperCase();
  if (code.length === 4) {
    return code[1] === 'N' ? code.slice(1, 3) : `S${code[3]}`;
  }
  return 'NF';
}

export function ScrapbookPaperStack({
  variant,
  group = 'NF',
  compact = false,
}: {
  variant: number;
  group?: string;
  compact?: boolean;
}) {
  const mode = Math.abs(variant) % 3;
  const underTint = UNDER_SHEET_TINT[group] || UNDER_SHEET_TINT.NF;
  const bSign = variant % 2 === 0 ? 1 : -1;
  const aSign = -bSign;

  const underBTransform = `translate(${bSign * 3.5}px, 5.5px) rotate(${bSign * 1.45}deg)`;
  const underATransform = `translate(${aSign * 2}px, 3px) rotate(${aSign * 0.9}deg)`;

  return (
    <div aria-hidden="true" className="scrapbook-paper-stack">
      {!compact && (
        <div
          className="scrapbook-sheet-wrap scrapbook-under-b-wrap"
          style={{ transform: underBTransform }}
        >
          <div
            className="scrapbook-under-sheet deckle-edge-1"
            style={{ backgroundColor: underTint }}
          />
        </div>
      )}

      <div
        className="scrapbook-sheet-wrap scrapbook-under-a-wrap"
        style={{ transform: compact ? 'translate(2px, 3px) rotate(0.75deg)' : underATransform }}
      >
        <div
          className="scrapbook-under-sheet deckle-edge-2"
          style={{ backgroundColor: compact ? underTint : '#E5DAC3' }}
        />
      </div>

      <div className="scrapbook-sheet-wrap scrapbook-top-wrap">
        <div className={`scrapbook-top-sheet deckle-edge-${mode}`} />
      </div>
    </div>
  );
}

export function AcornCraftEmblem({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_1px_2px_rgba(20,36,25,0.36)] transition-transform duration-300 group-hover:rotate-[-8deg]"
    >
      <path d="M14 3.5V6.6" stroke="#8C592E" strokeWidth="2.1" strokeLinecap="round" />
      <path
        d="M6.4 11.4C6.4 8.2 9.8 6.4 14 6.4C18.2 6.4 21.6 8.2 21.6 11.4H6.4Z"
        fill="#A56F3C"
        stroke="#704622"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M8.8 9.2H19.2M10.2 7.8L12 11.2M14 7.4V11.2M17.8 7.8L16 11.2"
        stroke="#784D26"
        strokeWidth="0.9"
        strokeLinecap="round"
        strokeOpacity="0.65"
      />
      <path
        d="M7.8 11.6C7.8 17.4 10.4 22.1 14 24.2C17.6 22.1 20.2 17.4 20.2 11.6Z"
        fill="#D69E57"
        stroke="#8B5A2B"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M10.8 14.2C10.8 16.8 11.6 19.2 12.8 21"
        stroke="#F4D39D"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeOpacity="0.7"
      />
    </svg>
  );
}

export function WoodButtonIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_1px_1px_rgba(56,42,34,0.18)]"
    >
      <circle cx="10" cy="10" r="8.5" fill="#C9975B" stroke="#9C6F3D" strokeWidth="1" />
      <circle cx="10" cy="10" r="6.3" stroke="#A67642" strokeWidth="0.7" strokeOpacity="0.65" />
      <circle cx="8" cy="8" r="1.15" fill="#5D3D1E" />
      <circle cx="12" cy="8" r="1.15" fill="#5D3D1E" />
      <circle cx="8" cy="12" r="1.15" fill="#5D3D1E" />
      <circle cx="12" cy="12" r="1.15" fill="#5D3D1E" />
    </svg>
  );
}

export function BrassPaperclipIcon() {
  return (
    <svg
      width="18"
      height="32"
      viewBox="0 0 20 36"
      fill="none"
      aria-hidden="true"
      className="absolute -top-3.5 left-5 z-20 pointer-events-none drop-shadow-[0_1px_2px_rgba(56,42,34,0.24)]"
    >
      <path
        d="M6.5 11V26.5C6.5 29.8 9.1 32.5 12.2 32.5C15.4 32.5 17.5 29.8 17.5 26.5V8.5C17.5 4.8 14.7 2 11 2C7.3 2 4.5 4.8 4.5 8.5V23.5C4.5 25.6 6.1 27.3 8.1 27.3C10.1 27.3 11.7 25.6 11.7 23.5V10.5"
        stroke="#B48B4E"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ScrapbookPhotoDecor({ variant }: { variant: number }) {
  const mode = Math.abs(variant) % 3;
  if (mode === 0) {
    return (
      <span
        aria-hidden="true"
        className="scrapbook-washi-tape scrapbook-washi-sage -top-2 -left-3 -rotate-[28deg]"
      />
    );
  }
  if (mode === 1) {
    return (
      <>
        <span aria-hidden="true" className="scrapbook-grid-note" />
        <BrassPaperclipIcon />
        <span aria-hidden="true" className="scrapbook-photo-corner scrapbook-photo-corner-br" />
      </>
    );
  }
  return (
    <>
      <span aria-hidden="true" className="scrapbook-photo-corner scrapbook-photo-corner-tl" />
      <span aria-hidden="true" className="scrapbook-photo-corner scrapbook-photo-corner-br" />
      <span
        aria-hidden="true"
        className="scrapbook-washi-tape scrapbook-washi-linen -top-2 -right-3 rotate-[25deg]"
      />
    </>
  );
}
