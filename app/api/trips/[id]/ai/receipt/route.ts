import { type NextRequest } from "next/server";
import { apiUser, badRequest } from "@/lib/auth";
import { aiMock, AiError, chatJsonStream } from "@/lib/ai/opencode";
import { receiptItemSchema, receiptResultSchema, type ReceiptItem } from "@/lib/ai/schemas";
import { ndjsonResponse } from "@/lib/ai/stream";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_IMAGE_BYTES = 4_000_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const MOCK: ReceiptItem = { merchant: "Ichiran Ramen Shibuya (一蘭 渋谷)", amount: 1980, currency: "JPY", category: "food" };

export async function POST(request: NextRequest, ctx: RouteContext<"/api/trips/[id]/ai/receipt">) {
  const { id: tripId } = await ctx.params;
  const auth = await apiUser();
  if ("error" in auth) return auth.error;

  // RLS: only members can read the trip. This also stops outsiders spending the AI key.
  const { data: trip } = await auth.supabase.from("trips").select("id").eq("id", tripId).maybeSingle();
  if (!trip) return badRequest("Trip not found", 404);

  const form = await request.formData().catch(() => null);
  const image = form?.get("image");
  if (!(image instanceof File)) return badRequest("Take or choose a photo of the receipt.");
  if (!/^image\/(jpeg|png|webp|gif)$/.test(image.type)) return badRequest("Images only (JPEG, PNG, WebP or GIF).", 415);
  if (image.size > MAX_IMAGE_BYTES) return badRequest("Image is too large (limit 4 MB).", 413);
  const b64 = Buffer.from(await image.arrayBuffer()).toString("base64");

  return ndjsonResponse(
    async (send) => {
      send({ t: "stage", id: "read" });
      if (aiMock()) {
        await sleep(700);
        send({ t: "item", data: MOCK });
        send({ t: "done" });
        return;
      }
      send({ t: "stage", id: "ai" });
      await chatJsonStream({
        messages: [
          {
            role: "system",
            content: [
              "You read one receipt or bill from a trip and return JSON only.",
              'merchant: the shop, restaurant or provider name in English, followed by the name as printed in parentheses when the receipt is not in English, e.g. "Ichiran Ramen (一蘭)". If the English name is not obvious, romanise it (e.g. "Matsumoto Kiyoshi") rather than inventing a translation. Keep it under 80 characters.',
              "amount: the grand total actually paid, tax included (合計 / 税込 / Total), never a subtotal (小計), a single line item, change or a tendered amount. JPY has no decimals. null if you cannot read a total.",
              "currency: ISO 4217 code (¥ on a Japanese receipt is JPY). null if unsure.",
              "category: one of food, shopping, activity, transport, accommodation, flights, other. Restaurants, cafes, bars and convenience-store meals are food; shops and souvenirs are shopping; tickets and admissions are activity; trains, taxis and buses are transport.",
              "Never guess: use null for amount or currency when unsure.",
              'Reply as {"items":[{merchant,amount,currency,category}]}. If the image is not a receipt, reply {"items":[]}.',
            ].join("\n"),
          },
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: `data:${image.type};base64,${b64}` } },
              { type: "text", text: "Read this receipt." },
            ],
          },
        ],
        schema: receiptResultSchema,
        itemSchema: receiptItemSchema,
        arrayKey: "items",
        name: "receipt",
        effort: "low",
        handlers: {
          onItem: (data) => send({ t: "item", data }),
          onProgress: (chars, thinking) => send({ t: "progress", chars, thinking }),
        },
      });
      send({ t: "done" });
    },
    (e) => (e instanceof AiError ? e.message : "Something went wrong reading that receipt."),
  );
}
