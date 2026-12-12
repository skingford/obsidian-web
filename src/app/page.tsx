"use client";
import dynamic from "next/dynamic";
const Workspace = dynamic(() => import("../workspace"), {
  ssr: false,
  loading: () => <div className="empty">正在读取…</div>,
});
export default function Page() {
  return <Workspace />;
}
