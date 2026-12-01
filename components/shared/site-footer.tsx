export function SiteFooter() {
  const wa = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;
  return (
    <>
      <footer className="mt-16 bg-navy py-10 text-sm text-white/80">
        <div className="mx-auto max-w-6xl px-4">© {new Date().getFullYear()} Casa Española · Spanish language academy · Online &amp; offline classes</div>
      </footer>
      {wa && (
        <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp"
           className="fixed bottom-5 right-5 z-50 rounded-full bg-green-600 px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-green-700">WhatsApp us</a>
      )}
    </>
  );
}
