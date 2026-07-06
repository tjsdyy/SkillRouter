import ClaudeSvg from "../assets/agent-icons/claude.svg?url";
import ClawSvg from "../assets/agent-icons/claw.svg?url";
import GeminiSvg from "../assets/agent-icons/gemini.svg?url";
import HermesPng from "../assets/agent-icons/hermes.png?url";
import OpenAISvg from "../assets/agent-icons/openai.svg?url";

interface AgentIconProps {
  platform: string;
  label: string;
  size?: number;
  className?: string;
}

const ICONS: Record<string, string> = {
  claude: ClaudeSvg,
  "claude-code": ClaudeSvg,
  codex: OpenAISvg,
  gemini: GeminiSvg,
  "gemini-cli": GeminiSvg,
  openclaw: ClawSvg,
  hermes: HermesPng,
};

const FALLBACK_TEXT: Record<string, string> = {
  cursor: "C",
  continue: "Co",
  windsurf: "W",
  openeva: "O",
};

function platformFromRouteId(id: string): string {
  return id.split("/")[0]?.toLowerCase() || id.toLowerCase();
}

export function AgentIcon({ platform, label, size = 18, className = "" }: AgentIconProps) {
  const key = platformFromRouteId(platform);
  const src = ICONS[key];

  if (src) {
    return (
      <img
        src={src}
        width={size}
        height={size}
        alt={label}
        className={`agent-brand-img ${className}`}
        loading="lazy"
      />
    );
  }

  return (
    <span className={`agent-brand-fallback ${className}`} aria-label={label}>
      {FALLBACK_TEXT[key] ?? label.slice(0, 1).toUpperCase()}
    </span>
  );
}
