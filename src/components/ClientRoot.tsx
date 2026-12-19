"use client";

import dynamic from "next/dynamic";

// microphone, Web Audio and the speech-recognition worker are browser-only
const App = dynamic(() => import("./App"), {
  ssr: false,
  loading: () => <div className="boot">LOADING…</div>,
});

export default function ClientRoot() {
  return <App />;
}
