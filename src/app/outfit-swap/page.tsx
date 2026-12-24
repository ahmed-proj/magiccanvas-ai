"use client";

import { useState } from "react";
import { Loader2, Shirt } from "lucide-react";
import { toast } from "sonner";
import { CreditEstimatePill } from "@/components/studio/credit-estimate-pill";
import { FileDropzone } from "@/components/studio/file-dropzone";
import { OutputStage } from "@/components/studio/output-stage";
import { WorkspaceLayout } from "@/components/studio/workspace-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useGeneration } from "@/hooks/use-generation";
import { usePersistedUpload } from "@/hooks/use-persisted-upload";
import { outfitSwapSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";

const GARMENT_TYPES = [
  { id: "entire_outfit", label: "Full Outfit" },
  { id: "upper_body", label: "Upper Body" },
  { id: "lower_body", label: "Lower Body" },
] as const;

export default function OutfitSwapPage() {
  const { state, isBusy, run, stopPolling } = useGeneration();
  const { asset: person, setAsset: setPerson } = usePersistedUpload(
    "outfit:person",
    "image"
  );
  const { asset: garment, setAsset: setGarment } = usePersistedUpload(
    "outfit:garment",
    "image"
  );
  const [garmentType, setGarmentType] =
    useState<(typeof GARMENT_TYPES)[number]["id"]>("entire_outfit");
  const [name, setName] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!person || !garment) {
      toast.error("Upload both a person photo and a garment image.");
      return;
    }
    const parsed = outfitSwapSchema.safeParse({
      tool: "ai-clothes-changer",
      name: name || undefined,
      personFilePath: person.path,
      garmentFilePath: garment.path,
      garmentType,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || "Invalid outfit swap input.");
      return;
    }
    await run(parsed.data, {
      tool: "ai-clothes-changer",
      name: parsed.data.name || undefined,
      params: parsed.data,
    });
  };

  return (
    <WorkspaceLayout
      tool="ai-clothes-changer"
      controls={
        <form onSubmit={handleSubmit} className="space-y-5">
          <FileDropzone
            label="Person Photo"
            hint="Standing or portrait photo with visible body"
            type="image"
            required
            value={person}
            disabled={isBusy}
            onChange={setPerson}
          />

          <FileDropzone
            label="Garment / Outfit Image"
            hint="Clean flat-lay, mannequin, or worn outfit photo"
            type="image"
            required
            value={garment}
            disabled={isBusy}
            onChange={setGarment}
          />

          <div className="space-y-2">
            <Label>Garment Region</Label>
            <div className="grid grid-cols-3 gap-2">
              {GARMENT_TYPES.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setGarmentType(g.id)}
                  className={cn(
                    "rounded-xl border py-2.5 px-2 text-xs font-semibold transition-all cursor-pointer",
                    garmentType === g.id
                      ? "border-primary bg-primary/12 text-primary dark:text-violet-200"
                      : "border-border bg-background/40 text-muted-foreground hover:border-primary/40"
                  )}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="outfit-name">Project Name (Optional)</Label>
            <Input
              id="outfit-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Summer Lookbook Try-On"
              disabled={isBusy}
            />
          </div>

          <CreditEstimatePill tool="ai-clothes-changer" />

          <Button
            type="submit"
            variant="glow"
            size="lg"
            className="w-full"
            disabled={isBusy || !person || !garment}
          >
            {isBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Swapping Outfit...
              </>
            ) : (
              <>
                <Shirt className="h-4 w-4" />
                Swap Outfit
              </>
            )}
          </Button>
        </form>
      }
      stage={
        <OutputStage
          tool="ai-clothes-changer"
          state={state}
          onStopPolling={stopPolling}
          onRegenerate={() =>
            void handleSubmit({ preventDefault: () => {} } as React.FormEvent)
          }
        />
      }
    />
  );
}
