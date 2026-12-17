// Маскот Buckly — фиолетовый блоб с монеткой. Настроения: happy / worried / broke.

interface Props {
  mood?: 'happy' | 'worried' | 'broke';
  size?: number;
  animate?: boolean;
}

const MOODS = {
  happy: { mouth: 'M36 52 Q44 60 52 52', brows: '', eyes: 'normal', coin: '#FACC15' },
  worried: { mouth: 'M37 55 Q44 51 51 55', brows: 'M33 36 L40 39 M55 36 L48 39', eyes: 'wide', coin: '#FBBF24' },
  broke: { mouth: 'M37 56 Q44 53 51 56', brows: 'M33 35 L40 38 M55 35 L48 38', eyes: 'sad', coin: '#D1D5DB' },
};

export default function Mascot({ mood = 'happy', size = 88, animate = true }: Props) {
  const m = MOODS[mood];
  return (
    <div className={animate ? 'animate-bob' : ''} style={{ width: size, height: size }}>
      <svg viewBox="0 0 88 88" width={size} height={size} aria-label={`маскот ${mood}`}>
        <defs>
          <radialGradient id="blobG" cx="35%" cy="30%" r="80%">
            <stop offset="0%" stopColor="#C084FC" />
            <stop offset="55%" stopColor="#A855F7" />
            <stop offset="100%" stopColor="#7C3AED" />
          </radialGradient>
          <linearGradient id="coinG" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={m.coin} />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        {/* тело-блоб */}
        <path
          d="M44 6 C64 6 78 20 78 40 C78 52 74 60 68 68 C62 76 54 82 44 82 C34 82 26 76 20 68 C14 60 10 52 10 40 C10 20 24 6 44 6 Z"
          fill="url(#blobG)"
        />
        {/* блик */}
        <ellipse cx="30" cy="22" rx="10" ry="6" fill="#FFFFFF" opacity="0.35" />
        {/* щёчки */}
        <circle cx="26" cy="48" r="5" fill="#F0ABFC" opacity="0.55" />
        <circle cx="62" cy="48" r="5" fill="#F0ABFC" opacity="0.55" />
        {/* брови */}
        {m.brows && <path d={m.brows} stroke="#3B0764" strokeWidth="2.4" strokeLinecap="round" fill="none" />}
        {/* глаза */}
        {m.eyes === 'normal' && (
          <>
            <circle cx="34" cy="42" r="4.4" fill="#1B1430" />
            <circle cx="54" cy="42" r="4.4" fill="#1B1430" />
            <circle cx="35.5" cy="40.5" r="1.5" fill="#fff" />
            <circle cx="55.5" cy="40.5" r="1.5" fill="#fff" />
          </>
        )}
        {m.eyes === 'wide' && (
          <>
            <circle cx="34" cy="42" r="5.4" fill="#fff" />
            <circle cx="54" cy="42" r="5.4" fill="#fff" />
            <circle cx="34.6" cy="42.6" r="2.6" fill="#1B1430" />
            <circle cx="54.6" cy="42.6" r="2.6" fill="#1B1430" />
          </>
        )}
        {m.eyes === 'sad' && (
          <>
            <path d="M29 43 Q34 38 39 43" stroke="#1B1430" strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M49 43 Q54 38 59 43" stroke="#1B1430" strokeWidth="3" fill="none" strokeLinecap="round" />
          </>
        )}
        {/* рот */}
        <path d={m.mouth} stroke="#1B1430" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        {/* монетка в лапке */}
        <g transform="translate(60,60)">
          <circle r="12" fill="url(#coinG)" stroke="#B45309" strokeWidth="1.6" />
          <circle r="8.4" fill="none" stroke="#FEF3C7" strokeWidth="1.4" opacity="0.8" />
          <text y="4" textAnchor="middle" fontSize="11" fontWeight="900" fill="#92400E" fontFamily="Nunito, sans-serif">
            $
          </text>
        </g>
      </svg>
    </div>
  );
}
