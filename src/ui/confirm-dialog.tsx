import { AlertDialog } from "radix-ui";
import { BOTTOM_PANEL } from "./bottom-panel";
import { Button } from "./button";

type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirm: string;
  cancel: string;
  /** For anything that takes something away. */
  destructive?: boolean;
  onConfirm: () => void;
};

/** A question, within reach of a thumb. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  return (
    <AlertDialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={BOTTOM_PANEL.overlay} />
        <AlertDialog.Content className={BOTTOM_PANEL.content}>
          <AlertDialog.Title className="text-2xl">{props.title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-muted-foreground">
            {props.description}
          </AlertDialog.Description>
          <div className="mt-6 grid gap-2">
            <AlertDialog.Action asChild onClick={props.onConfirm}>
              <Button size="large" look={props.destructive ? "danger" : "primary"}>
                {props.confirm}
              </Button>
            </AlertDialog.Action>
            <AlertDialog.Cancel asChild>
              <Button size="large" look={props.destructive ? "primary" : "quiet"}>
                {props.cancel}
              </Button>
            </AlertDialog.Cancel>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
