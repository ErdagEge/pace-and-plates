"use client";

import { ArrowDown, ArrowUp, Link2, Unlink2, type LucideIcon } from "lucide-react";
import { Fragment, useId, useLayoutEffect, useRef, useState } from "react";
import { joinBlocks, moveBlock, splitBlock } from "@/domain/plan";
import { NotSavedAlert } from "@/features/forms/form";
import { Button } from "@/ui/button";

type Item = { id: string; name: string };

type ArrangeProps = {
  /** What is moved together. With `supersets`, neighbours can be joined and separated. */
  blocks: Item[][];
  supersets?: boolean;
  /** Saves at once. */
  onChange: (blocks: string[][]) => Promise<void>;
  onDone: () => void;
};

/** Changes the order with buttons, which work with a thumb, a keyboard and a screen reader. */
export function Arrange({ blocks, supersets = false, onChange, onDone }: ArrangeProps) {
  const [news, setNews] = useState("");
  const [failed, setFailed] = useState(false);
  const prefix = useId();
  const ids = blocks.map((block) => block.map(({ id }) => id));
  const order = JSON.stringify(ids);

  // An element that moves on the page loses the focus, and a pressed button can disappear.
  const next = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (next.current) document.getElementById(next.current)?.focus();
    next.current = null;
  }, [order]);

  async function change(wanted: string[][], focus: string, message: string) {
    next.current = prefix + focus;
    setFailed(false);
    try {
      await onChange(wanted);
      setNews(message);
    } catch {
      setFailed(true);
    }
  }

  function move(index: number, by: -1 | 1) {
    const block = blocks[index]!;
    if (!blocks[index + by]) return;
    const names = block.map(({ name }) => name).join(" and ");
    void change(
      moveBlock(ids, index, by),
      `${by}${block[0]!.id}`,
      `${names}: now number ${index + by + 1} of ${blocks.length}`,
    );
  }

  const mover = (index: number, by: -1 | 1) => (
    <IconButton
      id={`${prefix}${by}${blocks[index]![0]!.id}`}
      icon={by < 0 ? ArrowUp : ArrowDown}
      label={`Move ${blocks[index]!.map(({ name }) => name).join(" and ")} ${by < 0 ? "up" : "down"}`}
      isOff={!blocks[index + by]}
      onClick={() => move(index, by)}
    />
  );

  return (
    <>
      <p role="status" className="sr-only">
        {news}
      </p>
      <ol className="grid gap-2">
        {blocks.map((block, index) => (
          <Fragment key={block[0]!.id}>
            <li className="flex items-center gap-1 rounded-2xl border border-border bg-card py-2 pr-2 pl-4">
              <div className="min-w-0 flex-1">
                {block.map(({ id, name }, place) => (
                  <Fragment key={id}>
                    {place > 0 && (
                      <Button
                        id={`${prefix}split${id}`}
                        look="quiet"
                        size="small"
                        className="-ml-4"
                        aria-label={`Separate ${block[place - 1]!.name} and ${name}`}
                        onClick={() =>
                          void change(
                            splitBlock(ids, index, place - 1),
                            `join${id}`,
                            `${block[place - 1]!.name} and ${name} are separate now`,
                          )
                        }
                      >
                        <Unlink2 aria-hidden className="size-4" /> Separate
                      </Button>
                    )}
                    <p className="font-heading font-bold wrap-anywhere">{name}</p>
                  </Fragment>
                ))}
              </div>
              {mover(index, -1)}
              {mover(index, 1)}
            </li>
            {supersets && blocks[index + 1] && (
              <li className="text-center">
                <Button
                  id={`${prefix}join${blocks[index + 1]![0]!.id}`}
                  look="quiet"
                  size="small"
                  aria-label={`Make superset of ${block.at(-1)!.name} and ${blocks[index + 1]![0]!.name}`}
                  onClick={() =>
                    void change(
                      joinBlocks(ids, index),
                      `split${blocks[index + 1]![0]!.id}`,
                      `${block.at(-1)!.name} and ${blocks[index + 1]![0]!.name} are a superset now`,
                    )
                  }
                >
                  <Link2 aria-hidden className="size-4" /> Make superset
                </Button>
              </li>
            )}
          </Fragment>
        ))}
      </ol>
      {failed && <NotSavedAlert className="mt-4" />}
      <Button className="mt-4 w-full" onClick={onDone}>
        Done
      </Button>
    </>
  );
}

type IconButtonProps = {
  id: string;
  icon: LucideIcon;
  label: string;
  isOff: boolean;
  onClick: () => void;
};

/** Stays in the tab order when it is off, so that moving something to the end keeps the focus. */
const IconButton = ({ id, icon: Icon, label, isOff, onClick }: IconButtonProps) => (
  <button
    type="button"
    id={id}
    aria-label={label}
    aria-disabled={isOff}
    onClick={onClick}
    className="grid size-12 shrink-0 place-items-center rounded-xl hover:bg-accent aria-disabled:cursor-default aria-disabled:opacity-30"
  >
    <Icon aria-hidden className="size-5" />
  </button>
);
