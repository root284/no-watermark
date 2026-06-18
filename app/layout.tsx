import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "워터마크 제거",
  description: "이미지를 올리고 버튼 한 번으로 워터마크를 제거하세요.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
