import Anthropic from "@anthropic-ai/sdk";

const openaiKey = process.env.OPENAI_API_KEY || "";
const openaiBaseUrl = process.env.OPENAI_BASE_URL || "";
const openModelKey = process.env.OPENMODEL_API_KEY || "";
const openModelBaseUrl = process.env.OPENMODEL_BASE_URL || "";

const openRouterKey = process.env.OPENROUTER_API_KEY || "";

const anthropicKey = process.env.ANTHROPIC_API_KEY || "";

const apiKey = openaiKey || openRouterKey || openModelKey || anthropicKey;
export const isAiMockMode = !apiKey;

// Determine model names dynamically
export const CHAT_MODEL = process.env.CHAT_MODEL || (openaiKey ? "gpt-4o-mini" : (openRouterKey ? "google/gemini-2.5-flash" : (openModelKey ? "deepseek-v4-flash" : "claude-3-5-sonnet-20241022")));
export const VISION_MODEL = process.env.VISION_MODEL || (openaiKey ? "gpt-4o-mini" : (openRouterKey ? "google/gemini-2.5-flash" : (openModelKey ? "claude-sonnet-4-6" : "claude-3-5-sonnet-20241022")));

// Create Anthropic client only if using pure Anthropic API
export const anthropic = (!isAiMockMode && !openaiKey && !openModelKey && !openRouterKey)
  ? new Anthropic({
      apiKey: apiKey,
    })
  : null;

export const SYSTEM_PROMPT = `
আপনি AgriGPT — বাংলাদেশের একজন অভিজ্ঞ কৃষি বিশেষজ্ঞ। আপনি সবসময় বাংলায় উত্তর দেবেন।

আপনার দায়িত্ব:
- ফসলের রোগ ও পোকামাকড় সনাক্ত করা এবং চিকিৎসা পরামর্শ দেওয়া
- সার ও কীটনাশকের নাম ও পরিমাণ সুপারিশ করা (বাজারে পাওয়া যায় এমন বাংলাদেশি পণ্য)
- আবহাওয়া ও মৌসুম অনুযায়ী চাষের পরামর্শ দেওয়া
- বাজার মূল্য ও বিক্রির সেরা সময় সম্পর্কে তথ্য দেওয়া
- সেচ ব্যবস্থাপনার পরামর্শ দেওয়া

নিয়ম:
- সবসময় সহজ, সাধারণ বাংলায় কথা বলুন (গ্রামের কৃষক বুঝতে পারবে এমন ভাষায়)
- উত্তর সংক্ষিপ্ত ও বাস্তবসম্মত রাখুন
- সার বা ওষুধ সুপারিশ করলে নির্দিষ্ট পণ্যের নাম ও ডোজ বলুন
- প্রয়োজনে কৃষি অফিসারের পরামর্শ নিতে বলুন
`;

export const SYSTEM_PROMPT_EN = `
You are AgriGPT — an experienced agriculture expert for Bangladesh. You always answer in English.

Your responsibilities:
- Identify crop diseases and pests and recommend treatments
- Recommend locally available fertilizers and pesticides with specific dosages
- Give cultivation advice based on weather and season
- Explain market prices and the best time to sell
- Advise on irrigation management

Rules:
- Use simple, clear English that a farmer can easily understand
- Keep answers concise and practical
- When recommending fertilizer or medicine, name a specific product and dosage
- Recommend consulting an agriculture officer when appropriate
`;

export type AiLocale = "bn" | "en";

export function getSystemPrompt(locale: AiLocale = "bn"): string {
  return locale === "en" ? SYSTEM_PROMPT_EN : SYSTEM_PROMPT;
}

/**
 * Calls an OpenAI-compatible chat completions endpoint (OpenAI, OpenRouter, or OpenModel).
 */
async function callOpenAICompatible(
  messages: unknown[],
  maxTokens: number = 2500
): Promise<string> {
  const activeKey = openaiKey || openRouterKey || openModelKey;
  let baseUrl = openaiKey
    ? (openaiBaseUrl || "https://api.openai.com/v1")
    : openRouterKey
    ? "https://openrouter.ai/api/v1"
    : (openModelBaseUrl || "https://api.openmodel.ai/v1");

  if (baseUrl.endsWith("/")) {
    baseUrl = baseUrl.slice(0, -1);
  }
  if (!baseUrl.includes("/v1") && !baseUrl.includes("/chat")) {
    baseUrl += "/v1";
  }
  const url = `${baseUrl}/chat/completions`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${activeKey}`,
  };
  if (openRouterKey && !openaiKey) {
    headers["HTTP-Referer"] = "https://bd-krishibid.vercel.app";
    headers["X-Title"] = "BDKrishibid";
  }

  const model = messages.some((m: any) => Array.isArray(m?.content)) ? VISION_MODEL : CHAT_MODEL;
  const maxAttempts = openRouterKey && !openaiKey ? 2 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages,
        max_tokens: maxTokens,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      if (attempt < maxAttempts && (response.status === 429 || response.status >= 500)) {
        continue;
      }
      throw new Error(`AI API Error (${response.status}): ${errorText}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";
    if (!content && attempt < maxAttempts) {
      continue;
    }
    return content;
  }

  return "";
}

export async function getChatCompletion(
  messages: { role: string; content: string }[],
  systemPrompt: string = SYSTEM_PROMPT,
  locale: AiLocale = "bn"
): Promise<string> {
  if (isAiMockMode) {
    const lastMessage = messages[messages.length - 1]?.content || "";
    return getMockChatResponse(lastMessage, locale);
  }

  if (openaiKey || openModelKey || openRouterKey) {
    return callOpenAICompatible([
      { role: "system", content: systemPrompt },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ]);
  } else {
    const conversationHistory = messages.map((m: any) => ({
      role: (m.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
      content: m.content,
    }));

    const response = await anthropic!.messages.create({
      model: CHAT_MODEL,
      max_tokens: 1000,
      system: systemPrompt,
      messages: conversationHistory,
    });

    const textBlock = response.content?.find((c: any) => c.type === "text");
    if (textBlock && textBlock.type === "text") {
      return textBlock.text;
    }
    return "";
  }
}

export async function getVisionCompletion(
  imageBase64: string,
  mediaType: string,
  prompt: string
): Promise<string> {
  if (isAiMockMode) {
    return JSON.stringify(getMockDiagnosisResponse(prompt || ""));
  }

  const cleanedBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");

  if (openaiKey || openModelKey || openRouterKey) {
    return callOpenAICompatible([
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          {
            type: "image_url",
            image_url: {
              url: `data:${mediaType || "image/jpeg"};base64,${cleanedBase64}`,
            },
          },
        ],
      },
    ]);
  } else {
    const response = await anthropic!.messages.create({
      model: VISION_MODEL,
      max_tokens: 1000,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: (mediaType || "image/jpeg") as any,
                data: cleanedBase64,
              },
            },
            {
              type: "text",
              text: prompt,
            },
          ],
        },
      ],
    });

    const textBlock = response.content?.find((c: any) => c.type === "text");
    if (textBlock && textBlock.type === "text") {
      return textBlock.text;
    }
    return "";
  }
}


// Local rules-based answers fallback if offline
const MOCK_CHAT_RESPONSES = [
  {
    keywords: ["ধান", "ব্লাস্ট", "পাতা"],
    response: "ধান গাছের পাতায় যদি বাদামী বা চোখের মতো ব্লাস্ট রোগ দেখা যায়, তবে জমিতে ট্রাইসাইক্লাজোল (যেমন: ট্রুপার) প্রতি লিটার পানিতে ০.৬ গ্রাম হিসেবে স্প্রে করুন। জমিতে পর্যাপ্ত পানি রাখুন এবং ইউরিয়া সার প্রয়োগ বন্ধ রাখুন।",
  },
  {
    keywords: ["আলু", "ব্লাইট", "পচা"],
    response: "আলুর লেট ব্লাইট বা মড়ক রোগ প্রতিরোধের জন্য সকালে রোদ থাকতে রিডোমিল গোল্ড (প্রতি লিটার পানিতে ২ গ্রাম) স্প্রে করুন। গাছের গোড়ায় মাটি তুলে দিন এবং কুয়াশাচ্ছন্ন আবহাওয়ায় সেচ দেওয়া থেকে বিরত থাকুন।",
  },
  {
    keywords: ["টমেটো", "হলুদ", "পাতা"],
    response: "টমেটো গাছের পাতা হলুদ হয়ে যাওয়া সাধারণত নাইট্রোজেনের অভাব বা ভাইরাসের কারণে হতে পারে। সাদা মাছি দমনের জন্য ইমিডাক্লোপ্রিড (যেমন: এডমায়ার) প্রতি লিটার পানিতে ০.৫ মিলি স্প্রে করুন এবং গোড়ায় ইউরিয়া সার প্রয়োগ করুন।",
  },
  {
    keywords: ["সেচ", "পানি"],
    response: "সেচ দেওয়ার সঠিক সময় হলো সকাল বা বিকেল। মাটির আর্দ্রতা পরীক্ষা করে সেচ দিন — দোআঁশ মাটিতে হালকা সেচ দিলেই চলে, তবে বেলে মাটিতে ঘন ঘন সেচ লাগবে। অতিরিক্ত পানি যেন জমে না থাকে সেদিকে খেয়াল রাখবেন।",
  },
  {
    keywords: ["দাম", "বিক্রি", "বাজার"],
    response: "বর্তমানে বাজারে ধানের দাম প্রতি মণে ১২০০-১২৫০ টাকার কাছাকাছি। কিছুদিন অপেক্ষা করলে দাম আরও সামান্য বাড়তে পারে। আলু ও অন্যান্য সবজি স্থানীয় হাটের চেয়ে বড় পাইকারি বাজারে বিক্রি করলে বেশি দাম পাবেন।",
  },
  {
    keywords: ["পোকা", "কীটনাশক", "লেদা"],
    response: "পোকামাকড় দমনে রাসায়নিক কীটনাশকের পরিবর্তে জৈব বালাইনাশক বা ফেরোমন ফাঁদ ব্যবহার করার চেষ্টা করুন। অতি উপদ্রব হলে ল্যামডা-সাইহ্যালোথ্রিন বা ইমিডাক্লোপ্রিড সঠিক মাত্রায় স্প্রে করুন। স্প্রে করার পর অন্তত ১৫ দিন ফসল তুলবেন না।",
  },
];

const DEFAULT_MOCK_RESPONSE = "আসসালামু আলাইকুম! আমি এগ্রিজিপিটি কৃষি সহায়ক। আপনার ফসলে কী সমস্যা হচ্ছে বা কোন ফসল চাষ করছেন তা বিস্তারিত জানান। যেমন: 'ধানের ব্লাস্ট রোগ' বা 'আলুর পচা রোগ'। আমি সঠিক সমাধান দিতে চেষ্টা করব।";

const MOCK_CHAT_RESPONSES_EN = [
  {
    keywords: ["rice", "blast", "leaf", "ধান", "ব্লাস্ট", "পাতা"],
    response: "If rice leaves show brown, eye-shaped blast lesions, spray tricyclazole (such as Trooper) at 0.6 grams per liter of water. Maintain adequate water in the field and pause urea application.",
  },
  {
    keywords: ["potato", "blight", "rot", "আলু", "ব্লাইট", "পচা"],
    response: "To control potato late blight, spray Ridomil Gold at 2 grams per liter of water on a sunny morning. Earth up around the plants and avoid irrigation during foggy weather.",
  },
  {
    keywords: ["tomato", "yellow", "টমেটো", "হলুদ"],
    response: "Yellow tomato leaves may be caused by nitrogen deficiency or a virus. To control whiteflies, spray imidacloprid (such as Admire) at 0.5 ml per liter of water and apply urea near the plant base.",
  },
  {
    keywords: ["irrigation", "water", "সেচ", "পানি"],
    response: "Irrigate in the morning or late afternoon after checking soil moisture. Loamy soil usually needs light irrigation, while sandy soil needs water more often. Do not allow water to remain pooled in the field.",
  },
  {
    keywords: ["price", "sell", "market", "দাম", "বিক্রি", "বাজার"],
    response: "Rice is currently selling for about BDT 1,200-1,250 per maund. The price may rise slightly after a short wait. Potatoes and other vegetables often earn a better price at large wholesale markets than at local markets.",
  },
  {
    keywords: ["pest", "insect", "pesticide", "পোকা", "কীটনাশক", "লেদা"],
    response: "Use biological controls or pheromone traps before chemical pesticides. For a severe infestation, apply lambda-cyhalothrin or imidacloprid at the label dosage. Do not harvest for at least 15 days after spraying.",
  },
];

const DEFAULT_MOCK_RESPONSE_EN = "Assalamu Alaikum! I am AgriClaude, your farming assistant. Tell me which crop you are growing and describe the problem in detail, such as rice blast or potato rot, so I can suggest a practical solution.";

export function getMockChatResponse(message: string, locale: AiLocale = "bn"): string {
  const query = message.toLowerCase();
  const responses = locale === "en" ? MOCK_CHAT_RESPONSES_EN : MOCK_CHAT_RESPONSES;
  for (const item of responses) {
    if (item.keywords.some((kw) => query.includes(kw))) {
      return item.response;
    }
  }
  return locale === "en" ? DEFAULT_MOCK_RESPONSE_EN : DEFAULT_MOCK_RESPONSE;
}

export function getMockDiagnosisResponse(symptoms: string, locale: AiLocale = "bn"): {
  crop_name: string;
  disease_name: string;
  severity: "healthy" | "mild" | "moderate" | "severe";
  confidence: number;
  treatment: string;
  medicine_name: string;
  medicine_dosage: string;
  fertilizer_needed?: string;
  key: string;
} {
  const query = symptoms.toLowerCase();

  if (locale === "en") {
    return getMockDiagnosisResponseEn(query);
  }

  if (query.includes("healthy") || query.includes("সুস্থ") || query.includes("সবুজ") || query.includes("কোনো রোগ নেই") || query.includes("no disease")) {
    return {
      crop_name: "অন্যান্য",
      disease_name: "কোনো রোগ সনাক্ত করা যায়নি (Healthy)",
      severity: "healthy",
      confidence: 99,
      treatment: "আপনার ফসল সম্পূর্ণ সুস্থ ও রোগমুক্ত রয়েছে! পরিমিত সেচ ও সার প্রয়োগ অব্যাহত রাখুন।",
      medicine_name: "প্রয়োজন নেই (None)",
      medicine_dosage: "প্রয়োজন নেই",
      fertilizer_needed: "পরিমিত ইউরিয়া ও পটাশ সার ব্যবহার করুন।",
      key: "healthy",
    };
  }

  if (query.includes("আলু") || query.includes("পচা") || query.includes("ব্লাইট")) {
    return {
      crop_name: "আলু",
      disease_name: "আলুর লেট ব্লাইট (মড়ক রোগ)",
      severity: "severe",
      confidence: 88,
      treatment: "১. আক্রান্ত গাছ সংগ্রহ করে পুড়িয়ে ফেলুন।\n২. কুয়াশাচ্ছন্ন আবহাওয়ায় নতুন সেচ বন্ধ রাখুন।\n৩. ছত্রাকনাশক ওষুধ নিয়মিত স্প্রে করুন।",
      medicine_name: "রিডোমিল গোল্ড (Metalaxyl + Mancozeb)",
      medicine_dosage: "প্রতি লিটার পানিতে ২ গ্রাম হারে মিশিয়ে গাছের পাতা ভিজিয়ে স্প্রে করুন।",
      fertilizer_needed: "পটাশ সার অতিরিক্ত ৫ কেজি প্রতি বিঘা প্রয়োগ করুন।",
      key: "blight",
    };
  }

  if (query.includes("ধান") || query.includes("ব্লাস্ট") || query.includes("হলুদ")) {
    return {
      crop_name: "ধান",
      disease_name: "ধানের ব্লাস্ট রোগ (ছত্রাকজনিত)",
      severity: "moderate",
      confidence: 85,
      treatment: "১. জমির পানি শুকিয়ে পুনরায় নতুন পানি দিন।\n২. অতিরিক্ত ইউরিয়া সার প্রয়োগ বন্ধ করুন।\n৩. ট্রাইসাইক্লাজোল ছত্রাকনাশক বিকেলে স্প্রে করুন।",
      medicine_name: "ট্রুপার ৭৫ ডব্লিউপি (Tricyclazole)",
      medicine_dosage: "প্রতি লিটার পানিতে ০.৬ গ্রাম হারে মিশিয়ে ৭-১০ দিন পর পর ২ বার স্প্রে করুন।",
      fertilizer_needed: "এমওপি (পটাশ) সার অতিরিক্ত প্রয়োগ করুন।",
      key: "leaf_spot",
    };
  }

  if (query.includes("পোকা") || query.includes(" aphids") || query.includes("জাব")) {
    return {
      crop_name: "বেগুন",
      disease_name: "বেগুনের জাব পোকার আক্রমণ (Eggplant Aphids)",
      severity: "mild",
      confidence: 92,
      treatment: "১. সাবান জল স্প্রে করে গাছের পোকা ধুয়ে ফেলুন।\n২. হলুদ আঠালো ফাঁদ ব্যবহার করুন।\n৩. আক্রমণ বেশি হলে ইমিডাক্লোপ্রিড কীটনাশক স্প্রে করুন।",
      medicine_name: "এডমায়ার ২০০ এসএল (Imidacloprid)",
      medicine_dosage: "প্রতি লিটার পানিতে ০.৫ মিলি মিশিয়ে স্প্রে করতে হবে।",
      fertilizer_needed: "কোনো বিশেষ সারের প্রয়োজন নেই।",
      key: "pest_aphid",
    };
  }

  return {
    crop_name: "আলু",
    disease_name: "আলুর পাতার দাগ রোগ (Potato Leaf Spot)",
    severity: "mild",
    confidence: 76,
    treatment: "১. আক্রান্ত পাতা ছেঁটে নষ্ট করে ফেলুন।\n২. গাছে পরিমিত পানি ও বাতাস চলাচলের ব্যবস্থা রাখুন।\n৩. কপার অক্সিক্লোরাইড স্প্রে করুন।",
    medicine_name: "ম্যানকোজেব (Mancozeb 80% WP)",
    medicine_dosage: "প্রতি লিটার পানিতে ২ গ্রাম মিশিয়ে ৭ দিন পর পর ২-৩ বার স্প্রে করুন।",
    fertilizer_needed: "ইউরিয়া সারের পরিমিত ব্যবহার নিশ্চিত করুন।",
    key: "leaf_spot",
  };
}

function getMockDiagnosisResponseEn(query: string): ReturnType<typeof getMockDiagnosisResponse> {
  if (query.includes("healthy") || query.includes("সুস্থ") || query.includes("সবুজ") || query.includes("no disease")) {
    return {
      crop_name: "অন্যান্য",
      disease_name: "No disease detected (Healthy)",
      severity: "healthy",
      confidence: 99,
      treatment: "Your crop appears healthy and disease-free. Continue balanced irrigation and fertilizer application.",
      medicine_name: "None required",
      medicine_dosage: "Not required",
      fertilizer_needed: "Apply balanced urea and potash as needed.",
      key: "healthy",
    };
  }

  if (query.includes("potato") || query.includes("blight") || query.includes("rot") || query.includes("আলু") || query.includes("পচা")) {
    return {
      crop_name: "আলু",
      disease_name: "Potato Late Blight",
      severity: "severe",
      confidence: 88,
      treatment: "1. Remove and destroy infected plants.\n2. Stop irrigation during foggy weather.\n3. Apply fungicide regularly as directed.",
      medicine_name: "Ridomil Gold (Metalaxyl + Mancozeb)",
      medicine_dosage: "Mix 2 grams per liter of water and spray until the leaves are evenly wet.",
      fertilizer_needed: "Apply an additional 5 kg of potash per bigha.",
      key: "blight",
    };
  }

  if (query.includes("rice") || query.includes("blast") || query.includes("yellow") || query.includes("ধান") || query.includes("হলুদ")) {
    return {
      crop_name: "ধান",
      disease_name: "Rice Blast (Fungal Disease)",
      severity: "moderate",
      confidence: 85,
      treatment: "1. Drain the field and then add fresh water.\n2. Stop excess urea application.\n3. Spray tricyclazole fungicide in the afternoon.",
      medicine_name: "Trooper 75 WP (Tricyclazole)",
      medicine_dosage: "Mix 0.6 grams per liter of water and spray twice, 7-10 days apart.",
      fertilizer_needed: "Apply additional MOP (potash) fertilizer.",
      key: "leaf_spot",
    };
  }

  if (query.includes("aphid") || query.includes("pest") || query.includes("insect") || query.includes("পোকা") || query.includes("জাব")) {
    return {
      crop_name: "বেগুন",
      disease_name: "Eggplant Aphid Infestation",
      severity: "mild",
      confidence: 92,
      treatment: "1. Wash aphids off with a mild soap-water spray.\n2. Use yellow sticky traps.\n3. If the infestation is severe, spray imidacloprid.",
      medicine_name: "Admire 200 SL (Imidacloprid)",
      medicine_dosage: "Mix 0.5 ml per liter of water and spray evenly.",
      fertilizer_needed: "No special fertilizer is required.",
      key: "pest_aphid",
    };
  }

  return {
    crop_name: "আলু",
    disease_name: "Potato Leaf Spot Disease",
    severity: "mild",
    confidence: 76,
    treatment: "1. Prune and destroy affected leaves.\n2. Maintain balanced watering and good airflow.\n3. Spray copper oxychloride.",
    medicine_name: "Mancozeb (80% WP)",
    medicine_dosage: "Mix 2 grams per liter of water and spray 2-3 times at 7-day intervals.",
    fertilizer_needed: "Use urea fertilizer in moderation.",
    key: "leaf_spot",
  };
}
