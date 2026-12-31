import { Dialog } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { BOTTOM_PANEL } from "./bottom-panel";
import { Button } from "./button";

type SheetProps = {
  /** The button that opens it. It gets the focus back afterwards. */
  trigger: ReactNode;
  title: string;
  /** What the choices are about. */
  description?: string;
  /** What the button at the end says. */
  close: string;
  children: ReactNode;
};

/** Things that are not needed all the time, within reach of a thumb. */
export function Sheet({ trigger, title, description, close, children }: SheetProps) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={BOTTOM_PANEL.overlay} />
        <Dialog.Content
          className={BOTTOM_PANEL.content}
          {...(!description && { "aria-describedby": undefined })}
        >
          <Dialog.Title className="text-2xl">{title}</Dialog.Title>
          {description && (
            <Dialog.Description className="mt-1 wrap-anywhere text-muted-foreground">
              {description}
            </Dialog.Description>
          )}
          <div className="mt-5 grid gap-2">
            {children}
            <SheetButton look="quiet">{close}</SheetButton>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Does something and closes the sheet. */
export const SheetButton = (props: Omit<ComponentProps<typeof Button>, "size">) => (
  <Dialog.Close asChild>
    <Button size="large" {...props} />
  </Dialog.Close>
);
