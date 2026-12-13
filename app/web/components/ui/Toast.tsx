"use client";

import { Check } from "lucide-react";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type ToastItem = { id: number; text: string; action?: { label: string; onClick: () => void } };
const Ctx = createContext<(text: string, action?: ToastItem["action"]) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const push = useCallback((text: string, action?: ToastItem["action"]) => {
    const id = ++seq.current;
    setItems((xs) => [...xs.slice(-2), { id, text, action }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), action ? 7000 : 3200);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto flex items-center gap-3 rounded-[12px] bg-main px-3.5 py-2 text-[13px] text-on-main shadow-lg animate-[wg-fade-in_.15s_ease-out]">
            <Check className="size-3.5 opacity-80" aria-hidden />
            <span>{t.text}</span>
            {t.action && (
              <button
                type="button"
                className="rounded-[8px] bg-accent px-2 py-0.5 text-[12px] font-[650] text-on-accent"
                onClick={() => {
                  t.action?.onClick();
                  setItems((xs) => xs.filter((x) => x.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  return useContext(Ctx);
}
