import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Creative Life | Sua rotina em foco, sua criação em ritmo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const MODULES = [
  "Agenda",
  "Hábitos",
  "Metas",
  "Leituras",
  "Notas",
  "Conteúdo",
] as const;

async function loadLogoDataUri(): Promise<string | null> {
  try {
    const filePath = join(process.cwd(), "public", "logo-icon.png");
    const buffer = await readFile(filePath);
    return `data:image/png;base64,${buffer.toString("base64")}`;
  } catch {
    return null;
  }
}

export default async function OpenGraphImage() {
  const logoDataUri = await loadLogoDataUri();

  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#050507",
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.09) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
          padding: "36px",
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          overflow: "hidden",
        }}
      >
        {/* Subtle deep-purple atmospheric lighting (zero green glow) */}
        <div
          style={{
            position: "absolute",
            top: "-180px",
            left: "-120px",
            width: "680px",
            height: "680px",
            borderRadius: "9999px",
            background:
              "radial-gradient(circle, rgba(46,16,101,0.72) 0%, rgba(26,11,59,0.28) 48%, transparent 72%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "-220px",
            right: "-100px",
            width: "700px",
            height: "640px",
            borderRadius: "9999px",
            background:
              "radial-gradient(circle, rgba(26,11,59,0.7) 0%, rgba(46,16,101,0.24) 50%, transparent 74%)",
          }}
        />

        {/* Editorial inner hairline frame */}
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            borderRadius: "24px",
            border: "1px solid rgba(255,255,255,0.08)",
            backgroundColor: "rgba(11,11,16,0.74)",
            padding: "44px 52px",
          }}
        >
          {/* Top Bar: Official Rocket Brand + Pill */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "14px",
              }}
            >
              {logoDataUri ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={logoDataUri}
                  alt=""
                  width={44}
                  height={44}
                  style={{
                    width: "44px",
                    height: "44px",
                    objectFit: "contain",
                  }}
                />
              ) : (
                <svg
                  width="44"
                  height="44"
                  viewBox="0 0 24 24"
                  fill="none"
                >
                  <path
                    d="M14.5 4.5C17.2 4.1 19.6 4.4 19.6 4.4C19.6 4.4 19.9 6.8 19.5 9.5C19 12.6 16.9 15.2 14.2 16.8L10.2 18.8L5.2 13.8L7.2 9.8C8.8 7.1 11.4 5 14.5 4.5Z"
                    stroke="#B8FF00"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="14.5" cy="9.5" r="1.8" fill="#B8FF00" />
                </svg>
              )}

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  fontSize: "26px",
                  fontWeight: 700,
                  letterSpacing: "-0.02em",
                  color: "#FAFAFA",
                }}
              >
                <span>Creative&nbsp;</span>
                <span style={{ color: "#B8FF00" }}>Life</span>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                borderRadius: "9999px",
                border: "1px solid rgba(255,255,255,0.12)",
                backgroundColor: "rgba(255,255,255,0.04)",
                padding: "10px 18px",
                fontSize: "15px",
                fontWeight: 600,
                color: "#D4D4D8",
              }}
            >
              Sistema Operacional Pessoal
            </div>
          </div>

          {/* Center Editorial Headline & Subtitle */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "20px",
              marginTop: "8px",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                fontSize: "64px",
                fontWeight: 800,
                lineHeight: 1.08,
                letterSpacing: "-0.035em",
              }}
            >
              <span style={{ color: "#FAFAFA" }}>Sua rotina em foco,</span>
              <span style={{ color: "#B8FF00" }}>sua criação em ritmo.</span>
            </div>

            <div
              style={{
                display: "flex",
                fontSize: "24px",
                fontWeight: 400,
                lineHeight: 1.45,
                color: "#A1A1AA",
                maxWidth: "820px",
              }}
            >
              Agenda, hábitos, metas, leituras, notas e estúdio de conteúdo
              sincronizados na nuvem.
            </div>
          </div>

          {/* Bottom Bar: Module Pills + Domain */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
              paddingTop: "18px",
              borderTop: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
              }}
            >
              {MODULES.map((label) => (
                <div
                  key={label}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    borderRadius: "9999px",
                    border: "1px solid rgba(255,255,255,0.1)",
                    backgroundColor: "rgba(255,255,255,0.035)",
                    padding: "7px 14px",
                    fontSize: "15px",
                    fontWeight: 600,
                    color: "#E4E4E7",
                  }}
                >
                  {label}
                </div>
              ))}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                fontSize: "18px",
                fontWeight: 700,
                letterSpacing: "-0.01em",
                color: "#B8FF00",
              }}
            >
              creativelife.vercel.app
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
