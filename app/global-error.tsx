"use client";
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (<html lang="en"><body style={{ fontFamily: "system-ui, sans-serif", background: "#F5F0E7", padding: "4rem 1rem", textAlign: "center", color: "#102B57" }}><h1>Something went wrong</h1><p>Please reload the page. If it continues, contact the academy.</p>{error.digest && <p style={{ fontFamily: "monospace", fontSize: 12 }}>Reference: {error.digest}</p>}<button onClick={reset} style={{ padding: "0.6rem 1.2rem", background: "#102B57", color: "white", border: 0, borderRadius: 6 }}>Try again</button></body></html>);
}
