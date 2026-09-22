"use client";

import { useEffect, useState } from "react";

export default function OfflineBanner() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    setOnline(navigator.onLine);
    function goOnline() {
      setOnline(true);
    }
    function goOffline() {
      setOnline(false);
    }
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  if (online) return null;

  return (
    <div className="fixed inset-x-0 bottom-[calc(58px+env(safe-area-inset-bottom))] z-[55] md:bottom-0 flex items-center justify-center gap-2 border-t border-line bg-warn-soft px-4 py-2 text-[13px] font-semibold text-warn">
      <span>📶 Sin conexión — mostrando lo último guardado en este dispositivo; lo que cargues se sincroniza solo al volver.</span>
    </div>
  );
}
