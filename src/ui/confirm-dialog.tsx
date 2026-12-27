import { AlertDialog } from "radix-ui";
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

/** A question at the bottom of a phone, within reach of a thumb, and centred on larger screens. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  return (
    <AlertDialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-charcoal/60" />
        <AlertDialog.Content className="fixed inset-x-0 bottom-0 z-50 max-h-dvh overflow-y-auto rounded-t-3xl bg-background px-5 pt-7 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-md sm:-translate-1/2 sm:rounded-3xl sm:p-7">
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
