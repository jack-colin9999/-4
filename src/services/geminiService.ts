import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export const getGameTips = async (score: number) => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `The player just scored ${score} points in a Missile Command style game. Give a very short, encouraging tip (max 15 words) in both English and Chinese.`,
    });
    return response.text;
  } catch (error) {
    console.error("Error fetching tips:", error);
    return "Keep defending! 继续防御！";
  }
};
