import { Settings2 } from "lucide-react";
import { NotSavedAlert } from "@/features/forms/form";
import { useSaving } from "@/features/forms/use-saving";
import { Sheet } from "@/ui/sheet";
import { Switch } from "@/ui/switch";
import { canKeepScreenOn } from "./use-screen-on";
import { useSwitch } from "./use-switch";

/** What the phone does during a workout. It belongs to this device and stays as it was chosen. */
export function WorkoutSettings({ isScreenRefused }: { isScreenRefused: boolean }) {
  const [hasSound, turnSound] = useSwitch("rest_sound");
  const [isScreenOn, turnScreen] = useSwitch("screen_on");
  const [save, hasFailed] = useSaving();

  return (
    <Sheet
      title="During a workout"
      close="Done"
      trigger={
        <button
          type="button"
          aria-label="Workout settings"
          className="-mr-3 grid size-12 shrink-0 place-items-center rounded-xl hover:bg-accent"
        >
          <Settings2 aria-hidden className="size-6" />
        </button>
      }
    >
      <Switch
        label="Sound when the rest is over"
        hint="Only while the app is open and the phone is not on silent."
        checked={hasSound ?? false}
        onChange={(isOn) => void save(turnSound(isOn))}
      />
      {canKeepScreenOn() && (
        <Switch
          label="Keep the screen on"
          hint="So the rest timer stays in sight. It needs more battery, and on an iPhone iOS 18.4 or newer."
          checked={isScreenOn ?? false}
          onChange={(isOn) => void save(turnScreen(isOn))}
        />
      )}
      {isScreenRefused && (
        <p role="status" className="text-sm text-destructive">
          The phone does not allow it right now. Low Power Mode can be the reason.
        </p>
      )}
      {hasFailed && <NotSavedAlert />}
    </Sheet>
  );
}
