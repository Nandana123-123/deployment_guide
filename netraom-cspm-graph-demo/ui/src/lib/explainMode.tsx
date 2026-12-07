import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import glossary from "@/data/glossary.json";

const KEY = "cspm_explain_mode";

const ExplainContext = createContext<{ on: boolean; setOn: (v: boolean) => void; glossary: Record<string, string> } | null>(
  null,
);

export function ExplainProvider({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(() => localStorage.getItem(KEY) === "1");

  useEffect(() => {
    localStorage.setItem(KEY, on ? "1" : "0");
  }, [on]);

  return (
    <ExplainContext.Provider value={{ on, setOn, glossary: glossary as Record<string, string> }}>
      {children}
    </ExplainContext.Provider>
  );
}

export function useExplainMode() {
  const ctx = useContext(ExplainContext);
  if (!ctx) throw new Error("ExplainProvider required");
  return ctx;
}