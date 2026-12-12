import "../style.css";
export const metadata = { title: "墨页 · 个人知识库" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    // Extensions can add attributes to the root element before hydration.
    <html lang="zh-CN" suppressHydrationWarning>
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
