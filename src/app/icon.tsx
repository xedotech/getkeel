import { ImageResponse } from "next/og";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: 32,
          height: 32,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0B0E0C",
        }}
      >
        <svg width="32" height="32" viewBox="0 0 32 32">
          <rect
            x="1"
            y="1"
            width="30"
            height="30"
            rx="2"
            fill="none"
            stroke="#3D8B7A"
            strokeWidth="1.2"
          />
          <path
            d="M16 5 L16 21"
            fill="none"
            stroke="#3D8B7A"
            strokeWidth="1.6"
            strokeLinecap="square"
          />
          <path
            d="M8 12 L16 21 L24 12"
            fill="none"
            stroke="#3D8B7A"
            strokeWidth="1.6"
            strokeLinecap="square"
          />
          <path d="M7 24 H25" stroke="#B4453A" strokeWidth="1.4" />
        </svg>
      </div>
    ),
    { ...size },
  );
}
