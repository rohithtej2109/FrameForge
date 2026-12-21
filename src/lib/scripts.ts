export interface ScriptLine {
  text: string;
  score: number;
  tags?: string[];
}

const vlog: ScriptLine[] = [
  { text: "Okay so today I'm showing you my real morning routine, not the Instagram version.", score: 0.92, tags: ["intro", "morning"] },
  { text: "First thing, I am not a five a.m. person, and I think that is completely fine.", score: 0.7 },
  { text: "I start with water, sunlight, and exactly one coffee before I touch my phone.", score: 0.75, tags: ["coffee", "morning"] },
  { text: "This desk is where most of the magic happens, and also most of the chaos.", score: 0.6, tags: ["desk"] },
  { text: "I keep my camera on this little arm so filming takes zero setup.", score: 0.78, tags: ["desk", "camera"] },
  { text: "The one rule that changed everything for me was batching my filming on Sundays.", score: 0.95, tags: ["tip"] },
  { text: "Three videos in one afternoon, and then I don't have to think about it all week.", score: 0.8 },
  { text: "Honestly, the biggest mistake I made as a new creator was waiting until I felt ready.", score: 0.9 },
  { text: "You are not going to feel ready, so film the thing anyway.", score: 0.96, tags: ["outro"] },
];

const tutorial: ScriptLine[] = [
  { text: "If Premiere Pro makes you feel stupid, this video is for you.", score: 0.95, tags: ["intro"] },
  { text: "The secret is that almost every edit is just three decisions.", score: 0.85 },
  { text: "Cut the silence, add captions, and keep the pacing tight.", score: 0.9, tags: ["tip"] },
  { text: "I am going to show you how to do all three in under five minutes.", score: 0.8 },
  { text: "First, let the editor find the pauses and filler words automatically.", score: 0.82, tags: ["screen"] },
  { text: "Second, pick a caption style that matches your brand and keep it consistent.", score: 0.8, tags: ["screen"] },
  { text: "Third, export with a preset so your video fits the platform perfectly.", score: 0.78, tags: ["screen"] },
  { text: "That is the whole workflow, and it works for lectures, vlogs, and client work.", score: 0.88, tags: ["outro"] },
];

const podcast: ScriptLine[] = [
  { text: "Welcome back to the show, today we are talking about why most channels stall at a thousand subscribers.", score: 0.9, tags: ["intro"] },
  { text: "Thanks for having me, I have been wanting to talk about this for a while.", score: 0.6 },
  { text: "I think the problem is that creators treat every video like it has to go viral.", score: 0.85 },
  { text: "Exactly, and that makes them burn out before they find their format.", score: 0.8 },
  { text: "My channel only grew when I started making videos for one specific person.", score: 0.92, tags: ["insight"] },
  { text: "Can you tell me about the moment that clicked for you?", score: 0.65 },
  { text: "I deleted a hundred drafts and made a video I was scared to publish.", score: 0.88 },
  { text: "And that video did better than anything else you had made?", score: 0.6 },
  { text: "Four times better, and more importantly, I finally enjoyed making it.", score: 0.9, tags: ["outro"] },
];

const lecture: ScriptLine[] = [
  { text: "Today we are going to understand photosynthesis in a way you will actually remember.", score: 0.9, tags: ["intro", "board"] },
  { text: "Photosynthesis is how plants turn light energy into chemical energy.", score: 0.85, tags: ["board", "concept"] },
  { text: "It happens in the chloroplast, and chlorophyll is the pigment that captures the light.", score: 0.8, tags: ["board"] },
  { text: "The full equation is six CO2 plus six H2O, in the presence of light, giving glucose and oxygen.", score: 0.88, tags: ["board", "equation"] },
  { text: "A common exam mistake is forgetting that light is essential for the light dependent reactions.", score: 0.93, tags: ["exam tip"] },
  { text: "Let's break this into two stages: the light reactions and the Calvin cycle.", score: 0.8 },
  { text: "The light reactions happen in the thylakoid membrane and produce ATP and NADPH.", score: 0.75, tags: ["board"] },
  { text: "The Calvin cycle uses that energy in the stroma to fix carbon dioxide into glucose.", score: 0.82, tags: ["board"] },
  { text: "If you remember nothing else, remember that the light reactions make the energy and the Calvin cycle spends it.", score: 0.97, tags: ["summary"] },
  { text: "Here is a quick question to test yourself before the next section.", score: 0.7, tags: ["quiz"] },
];

const business: ScriptLine[] = [
  { text: "Hi everyone, we are Roast and Co, and this is our biggest announcement yet.", score: 0.88, tags: ["intro"] },
  { text: "After eight months of testing, our Autumn Blend is finally here.", score: 0.9, tags: ["product"] },
  { text: "It is a medium roast with notes of hazelnut, dark chocolate, and a little orange zest.", score: 0.85, tags: ["product"] },
  { text: "We source the beans from a family farm in Coorg and roast them in small batches every Tuesday.", score: 0.8, tags: ["craft"] },
  { text: "The first hundred orders get a free ceramic pour-over cup.", score: 0.95, tags: ["offer"] },
  { text: "You can order online or just walk in, we would love to see you.", score: 0.75, tags: ["outro"] },
];

const lifestyle: ScriptLine[] = [
  { text: "Three lighting tips that will instantly make your Reels look expensive.", score: 0.96, tags: ["intro", "hook"] },
  { text: "One, face a window and turn off your ceiling lights.", score: 0.9, tags: ["tip"] },
  { text: "Two, put a white sheet or a reflector on the opposite side to soften the shadows.", score: 0.85, tags: ["tip"] },
  { text: "Three, keep the light source in front of you, never behind you.", score: 0.88, tags: ["tip"] },
  { text: "Save this for your next shoot.", score: 0.8, tags: ["outro"] },
];

const gaming: ScriptLine[] = [
  { text: "Okay chat, we are ranked top five hundred and we are not stopping here.", score: 0.9, tags: ["intro", "gameplay"] },
  { text: "Watch how I use the smoke to take control of mid.", score: 0.85, tags: ["gameplay"] },
  { text: "That flick was absolutely insane, I am not even going to pretend it was on purpose.", score: 0.95, tags: ["highlight"] },
  { text: "The trick is crosshair placement, keep it at head height all the time.", score: 0.8, tags: ["tip"] },
  { text: "Alright, one more game and then we switch to viewer matches.", score: 0.7, tags: ["outro"] },
];

const news: ScriptLine[] = [
  { text: "Good evening, here are the three stories shaping your city tonight.", score: 0.9, tags: ["intro"] },
  { text: "First, the metro's new line opens Monday, cutting the commute by twenty minutes.", score: 0.85 },
  { text: "Officials say the fare structure will stay unchanged for the first year.", score: 0.7 },
  { text: "In sport, the home team pulled off a stunning comeback in the final over.", score: 0.92, tags: ["sport"] },
  { text: "And finally, a look at the weekend weather, which is going to be sunny.", score: 0.6, tags: ["outro"] },
];

const wedding: ScriptLine[] = [
  { text: "It was the kind of morning where everything simply felt right.", score: 0.9, tags: ["intro"] },
  { text: "The ceremony took place under the old banyan tree, just as she had always imagined.", score: 0.85 },
  { text: "There was not a dry eye when the vows were exchanged.", score: 0.95, tags: ["vows"] },
  { text: "As the sun set, the dance floor filled and nobody wanted the night to end.", score: 0.88, tags: ["reception"] },
];

const cinematic: ScriptLine[] = [
  { text: "Some mornings, the mountain decides whether you climb.", score: 0.92, tags: ["intro", "landscape"] },
  { text: "We packed light and started before the first light.", score: 0.75 },
  { text: "The trail disappears above the clouds, and so does every worry you brought with you.", score: 0.9 },
  { text: "By noon we reached the ridge, and the valley opened up below us.", score: 0.85, tags: ["landscape"] },
  { text: "If you ever get the chance, take it.", score: 0.88, tags: ["outro"] },
];

const taCooking: ScriptLine[] = [
  { text: "வணக்கம்! இன்று நாம் ஒரே நிமிடத்தில் சாம்பார் செய்யப் போகிறோம்.", score: 0.92, tags: ["intro"] },
  { text: "முதலில் துவரம் பருப்பை நன்கு வேகவைத்துக் கொள்ளுங்கள்.", score: 0.8 },
  { text: "அடுப்பில் எண்ணெயை சூடாக்கி, கடுகு, பெருங்காயம், கறிவேப்பிலை சேருங்கள்.", score: 0.85 },
  { text: "பிறகு வெங்காயம், தக்காளி மற்றும் சாம்பார் பொடி சேர்த்து வதக்குங்கள்.", score: 0.82 },
  { text: "இப்போது வேகவைத்த பருப்பு மற்றும் தண்ணீரை ஊற்றி கொதிக்க வைக்கவும்.", score: 0.8 },
  { text: "இறுதியாக புதினா இலை சேர்த்து, பத்து நிமிடம் குறைந்த தீயில் வேகவைக்கவும்.", score: 0.86 },
  { text: "சூடான இட்லி அல்லது தோசையுடன் சாம்பார் சுவைத்து பாருங்கள்!", score: 0.95, tags: ["outro"] },
];

const hiTech: ScriptLine[] = [
  { text: "नमस्कार दोस्तों! आज हम बात करेंगे कि बीस हज़ार रुपये से कम में सबसे अच्छा फ़ोन कौन सा है।", score: 0.9, tags: ["intro"] },
  { text: "इस साल तीन फ़ोन बाज़ार में सबसे आगे हैं, लेकिन सिर्फ़ एक मेरी पसंद है।", score: 0.82 },
  { text: "पहला है कैमरा — रात के फ़ोटो अब भी इस कीमत में बहुत अच्छे आते हैं।", score: 0.78 },
  { text: "दूसरा है बैटरी — पूरे दिन चलती है, भले ही आप गेमिंग करते हो।", score: 0.8 },
  { text: "तीसरा और सबसे ज़रूरी, सॉफ़्टवेयर अपडेट का वादा चार साल का है।", score: 0.88 },
  { text: "अगर आपका बजट थोड़ा कम है, तो पिछले साल वाला मॉडल अब भी बहुत अच्छा है।", score: 0.75 },
  { text: "मेरा फ़ैसला सीधा है — कैमरा चाहिए तो पहला, वरना दूसरा ले लो।", score: 0.94, tags: ["outro"] },
];

export const SCRIPTS: Record<string, ScriptLine[]> = {
  vlog,
  tutorial,
  podcast,
  lecture,
  business,
  lifestyle,
  gaming,
  news,
  wedding,
  cinematic,
  ta_cooking: taCooking,
  hi_tech: hiTech,
};

export const FILLERS: Record<string, string[]> = {
  en: ["um", "uh", "like", "you know"],
  ta: ["அம்", "ஆமாம்"],
  hi: ["अम", "मतलब"],
};

export const RETAKES: Record<string, string> = {
  en: "wait, let me start that one again",
  ta: "ஒரு நிமிடம், மறுபடியும் சொல்கிறேன்",
  hi: "एक मिनट, एक बार फिर से",
};

export function scriptFor(template: string, language: string): ScriptLine[] {
  if (language === "ta") return SCRIPTS.ta_cooking;
  if (language === "hi") return SCRIPTS.hi_tech;
  return SCRIPTS[template] ?? vlog;
}
