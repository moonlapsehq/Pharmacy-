"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteProduct, setProductsState } from "../actions";

export function ProductLifecycle({
  id,
  archived,
  canDelete,
}: {
  id: string;
  archived: boolean;
  canDelete: boolean;
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const go = (
    fn: () => Promise<{ ok: boolean; error?: string }>,
    done: string,
    to?: string,
  ) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error ?? "Something went wrong.");
      toast.success(done);
      if (to) router.push(to);
      else router.refresh();
    });

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <p className="text-sm font-semibold">
        {archived ? "Archived" : "Remove from the shop"}
      </p>
      <p className="mt-1 mb-3 text-xs text-muted-foreground">
        {archived
          ? "Hidden from the website. Restore it as a hidden draft, or delete it for good."
          : "Archiving hides it from the website and the product list. You can restore it later."}
      </p>
      <div className="flex flex-wrap gap-2">
        {archived ? (
          <>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() =>
                go(
                  () => setProductsState([id], "restore"),
                  "Restored as a hidden draft.",
                )
              }
            >
              Restore
            </Button>
            {canDelete && (
              <Button
                variant="destructive"
                disabled={pending}
                onClick={() => {
                  if (
                    window.confirm(
                      "Delete this product and its photos for good?",
                    )
                  )
                    go(
                      () => deleteProduct(id),
                      "Deleted.",
                      "/products?status=archived",
                    );
                }}
              >
                Delete for good
              </Button>
            )}
          </>
        ) : (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              go(
                () => setProductsState([id], "archive"),
                "Archived and hidden from the website.",
              )
            }
          >
            Archive
          </Button>
        )}
      </div>
    </div>
  );
}
