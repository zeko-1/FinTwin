export function VoiceMascot() {
  return (
    <svg
      className="lab-voice-mascot"
      viewBox="0 0 104 86"
      width={104}
      height={86}
      aria-hidden="true"
      focusable="false"
    >
      <ellipse cx="51" cy="79" rx="34" ry="3.5" fill="#20496b" opacity=".16" />
      <g className="lab-voice-mascot-body">
        <path
          d="M50 18V10M23 44h-7v9M79 41h5v13"
          fill="none"
          stroke="#416887"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16 49v4m68-10v10"
          fill="none"
          stroke="#d9f2ff"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle
          className="lab-voice-mascot-signal"
          cx="50"
          cy="9"
          r="6.7"
          fill="none"
          stroke="#237fc6"
          strokeWidth="1.15"
        />
        <circle
          cx="50"
          cy="9"
          r="3.6"
          fill="#f3fbff"
          stroke="#325d84"
          strokeWidth="1.3"
        />
        <rect
          x="31"
          y="65"
          width="39"
          height="12"
          rx="4"
          fill="#5d95bd"
          stroke="#20496b"
          strokeWidth="1.5"
        />
        <rect
          x="22"
          y="17"
          width="58"
          height="53"
          rx="14"
          fill="#73add8"
          stroke="#20496b"
          strokeWidth="1.9"
        />
        <rect x="26" y="21" width="50" height="45" rx="11" fill="#b5ddf2" />
        <rect
          x="29"
          y="25"
          width="44"
          height="38"
          rx="8"
          fill="#e4f6ff"
          stroke="#f3fbff"
          strokeWidth="1.5"
        />
        <path
          d="M30 48c7-4 12 3 19 1s10-3 15-1c3 1 5 1 8-1v8a7 7 0 0 1-7 7H37a7 7 0 0 1-7-7Z"
          fill="#75d6da"
        />
        <path
          d="M31 48c6-3 11 2 17 1s11-3 16-1c3 1 5 1 7 0"
          fill="none"
          stroke="#edffff"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <path
          d="M34 38v-5a4 4 0 0 1 4-4h17"
          fill="none"
          stroke="#f3fbff"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <g className="lab-voice-mascot-eyes" fill="#123553">
          <ellipse cx="42.5" cy="39.5" rx="2.5" ry="3.15" />
          <ellipse cx="59.5" cy="39.5" rx="2.5" ry="3.15" />
          <circle cx="43.15" cy="38.3" r=".7" fill="#f3fbff" />
          <circle cx="60.15" cy="38.3" r=".7" fill="#f3fbff" />
        </g>
        <path
          className="lab-voice-mascot-smile"
          d="M47.5 45.6q3.5 3.4 7 0"
          fill="none"
          stroke="#204c71"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        <ellipse
          className="lab-voice-mascot-listening-mouth"
          cx="51"
          cy="46"
          rx="2.2"
          ry="2.6"
          fill="#204c71"
        />
        <g fill="#e4fff9">
          <circle
            className="lab-voice-mascot-bubble"
            cx="41"
            cy="55.5"
            r="1.6"
          />
          <circle
            className="lab-voice-mascot-bubble"
            cx="59"
            cy="57.5"
            r="1.25"
          />
          <circle
            className="lab-voice-mascot-bubble"
            cx="64"
            cy="53.7"
            r=".9"
          />
        </g>
        <path
          d="M41 73.2h15"
          fill="none"
          stroke="#d9f2ff"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        <circle
          className="lab-voice-mascot-badge"
          cx="78.5"
          cy="66.5"
          r="11.3"
          fill="#f3fbff"
          stroke="#20496b"
          strokeWidth="1.55"
        />
        <rect
          x="76.2"
          y="59.9"
          width="4.6"
          height="7.8"
          rx="2.3"
          fill="#204c71"
        />
        <path
          d="M74.3 65.5a4.2 4.2 0 0 0 8.4 0m-4.2 4.2v3m-2.4 0h4.8"
          fill="none"
          stroke="#204c71"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
