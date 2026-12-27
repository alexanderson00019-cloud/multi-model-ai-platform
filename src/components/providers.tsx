"use client";

import { Tooltip } from "radix-ui";
import { Toaster } from "sonner";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Tooltip.Provider delayDuration={400}>
      {children}
      <Toaster
        position="top-center"
        toastOptions={{
          classNames: {
            toast: "!rounded-xl !border-0 !bg-ink !text-panel !shadow-pop !font-sans",
            description: "!text-panel/75",
            actionButton: "!bg-panel !text-ink",
          },
        }}
      />
    </Tooltip.Provider>
  );
}
