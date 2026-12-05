import { NextRequest, NextResponse } from "next/server";
import { uploadImage } from "@/lib/cloudinary";
import { getVisionCompletion, getMockDiagnosisResponse, isAiMockMode } from "@/lib/anthropic";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let activeLocale: "bn" | "en" = "bn";
  try {
    const { imageBase64, mediaType, symptoms, farmerId, locale } = await req.json();
    activeLocale = locale === "en" ? "en" : "bn";

    if (!imageBase64) {
      return NextResponse.json({ error: "Image is required" }, { status: 400 });
    }

    // 1. Upload to Cloudinary
    const imageUrl = await uploadImage(imageBase64, mediaType || "image/jpeg");

    let diagnosisResult;

    if (isAiMockMode) {
      diagnosisResult = getMockDiagnosisResponse(symptoms || "", activeLocale);
    } else {
      const prompt = activeLocale === "en"
        ? `Analyze this crop image and return only valid JSON:
{
  "crop_name": "The Bangla name of the crop shown - choose only from: ধান, আলু, গম, বেগুন, টমেটো, অন্যান্য",
  "disease_name": "Disease name in English",
  "severity": "healthy|mild|moderate|severe",
  "confidence": 85,
  "treatment": "Treatment steps in clear English",
  "medicine_name": "Name of a medicine available in Bangladesh",
  "medicine_dosage": "Dosage and application instructions",
  "fertilizer_needed": "Required fertilizer, if any",
  "key": "leaf_spot|blight|pest_aphid|healthy"
}`
        : `এই ছবিটি বিশ্লেষণ করুন এবং শুধুমাত্র JSON ফরম্যাটে উত্তর দিন:
{
  "crop_name": "ছবিতে যে ফসল দেখা যাচ্ছে তার বাংলা নাম - শুধুমাত্র এগুলো থেকে বেছে নিন: ধান, আলু, গম, বেগুন, টমেটো, অন্যান্য",
  "disease_name": "রোগের নাম বাংলায়",
  "severity": "healthy|mild|moderate|severe",
  "confidence": 85,
  "treatment": "চিকিৎসার ধাপসমূহ বাংলায়",
  "medicine_name": "বাংলাদেশে পাওয়া যায় এমন ওষুধের নাম",
  "medicine_dosage": "মাত্রা ও প্রয়োগ পদ্ধতি",
  "fertilizer_needed": "প্রয়োজনীয় সারের নাম (যদি থাকে)",
  "key": "leaf_spot|blight|pest_aphid|healthy"
}`;

      const contentText = await getVisionCompletion(imageBase64, mediaType || "image/jpeg", prompt);
      
      const jsonStart = contentText.indexOf("{");
      const jsonEnd = contentText.lastIndexOf("}") + 1;
      
      if (jsonStart !== -1 && jsonEnd > jsonStart) {
        const rawJson = contentText.slice(jsonStart, jsonEnd);
        diagnosisResult = JSON.parse(rawJson);
      } else {
        throw new Error("Could not parse JSON from vision response");
      }
    }

    return NextResponse.json({
      imageUrl,
      ...diagnosisResult,
    });
  } catch (error: any) {
    console.error("Diagnosis API Error:", error);
    return NextResponse.json(
      {
        error:
          activeLocale === "en"
            ? "The crop could not be diagnosed. Please try again."
            : "রোগ নির্ণয় করা যায়নি। দয়া করে আবার চেষ্টা করুন।",
      },
      { status: 500 }
    );
  }
}
