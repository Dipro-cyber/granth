import type { Chapter, Flashcard } from '../types';
import { DAY_MS, createInitialFlashcard } from '../lib/sm2';

export const SEED_CHAPTERS: Chapter[] = [
  {
    id: 'atomic-habits-ch1',
    bookTitle: 'Atomic Habits',
    author: 'James Clear',
    chapterTitle: 'The 1% System & Habit Loop',
    chapterNumber: 1,
    accentHex: '#E96C2F',
    coverImage: '/src/assets/images/cover_atomic_habits_1798297582153.jpg',
    readingMinutes: 6,
    sourceKind: 'seed',
    sourceText:
      'Habits are the compound interest of self-improvement. Getting 1% better every day makes you 37 times better after one year, while getting 1% worse declines nearly to zero. Goals describe the results you want to achieve; systems describe the daily processes that lead to those results. Every habit runs through a four-step neurological loop: cue, craving, response, and reward. The cue triggers your brain to initiate a behavior, craving supplies motivation, response is the actual action performed, and reward teaches your brain whether this loop is worth remembering. True lasting behavior change is identity-based: instead of focusing only on a goal like running a marathon, become the type of person who never misses a workout.',
    keyConcepts: [
      {
        id: 'ah-c1',
        term: '1% Compounding',
        explanation: 'Tiny daily improvements accumulate exponentially — 1% better daily compounds to 37x over a year.',
        keywords: ['1%', 'one percent', 'compound', '37', 'tiny'],
      },
      {
        id: 'ah-c2',
        term: 'Systems Over Goals',
        explanation: 'Winners and losers share the same goals; repeatable daily systems determine long-term outcomes.',
        keywords: ['system', 'process', 'goal', 'routine', 'daily'],
      },
      {
        id: 'ah-c3',
        term: 'Habit Loop',
        explanation: 'Every habit follows four stages: Cue, Craving, Response, and Reward.',
        keywords: ['loop', 'cue', 'craving', 'response', 'reward'],
      },
      {
        id: 'ah-c4',
        term: 'Identity-Based Change',
        explanation: 'Cast daily votes for the type of person you want to become rather than chasing surface outcomes.',
        keywords: ['identity', 'become', 'person', 'vote', 'who you are'],
      },
    ],
    translations: {
      'en-IN': {
        summary:
          'Breakthroughs rarely come from massive overnight changes. Small 1% daily habits compound like interest, driven by a four-step loop (Cue → Craving → Response → Reward). Replace outcome-obsessed goals with repeatable systems and identity-based votes.',
        audioScript:
          'Welcome to your Atomic Habits audio brief. Most people obsess over dramatic goals, but lasting change behaves like compound interest. If you get just one percent better every day for a year, you end up thirty-seven times better. Behind every habit is a simple four-step loop: a cue sparks a craving, your craving drives a response, and the reward locks the loop into memory. The deepest upgrade is identity-based: instead of saying I want to read a book, become the person who reads two pages every morning. Ready for the Retention Dojo? Hit record and explain the loop back in sixty seconds.',
        takeaways: [
          '1% daily improvements compound to ~37x growth across 365 days; 1% decline erodes silently toward zero.',
          'Fall to the level of your systems — goals set direction, systems produce daily progress.',
          'Design habits around Cue (obvious), Craving (attractive), Response (easy), and Reward (satisfying).',
          'Every small action is a vote cast for your future identity.',
        ],
        feynmanPrompt:
          'Explain why systems beat goals and walk through all 4 steps of the Habit Loop using one habit from your own morning.',
        engine: 'seed',
        updatedAt: Date.now() - 2 * DAY_MS,
      },
      hinglish: {
        summary:
          'Bade results ek raat mein nahi aate. Har roz sirf 1% behtar banne se ek saal mein 37x compounding growth milti hai. Har aadat chaar steps ke loop par chalti hai: Cue, Craving, Response aur Reward. Sirf goal set karne ke bajay daily system aur identity par focus karo.',
        audioScript:
          'Chaliye Atomic Habits ka core idea simple Hinglish mein samajhte hain. Hum sab bade New Year goals banaate hain, par asli game 1 percent compounding ka hai. Roz sirf thoda behtar hone se ek saal mein thirty-seven times farak padta hai. Har habit ek four-step loop follow karti hai: pehle Cue, phir Craving, phir aapka Response, aur end mein Reward. Jab aap roz do page padhte hain, toh aap sirf book khatam nahi kar rahe — aap apne brain ko vote de rahe hain ki main ek reader hoon. Ab aapki baari: sixty seconds mein apne shabdon mein explain kariye.',
        takeaways: [
          'Roz 1% improvement se saal ke end mein ~37x compound result milta hai.',
          'Goal sirf manzil batata hai; daily system aapko roz wahan tak le jaata hai.',
          'Habit loop yaad rakhein: Cue (ishara) → Craving (chahat) → Response (action) → Reward (inaam).',
          'Identity badlo: "mujhe book padhni hai" nahi, "main ek reader hoon."',
        ],
        feynmanPrompt:
          'Apne morning routine ke ek example se Habit Loop ke chaar steps aur 1% compounding ko Hinglish mein samjhao.',
        engine: 'seed',
        updatedAt: Date.now() - 2 * DAY_MS,
      },
      'hi-IN': {
        summary:
          'बड़े बदलाव अचानक नहीं होते। हर दिन केवल 1% बेहतर बनने से एक साल में लगभग 37 गुना वृद्धि होती है। प्रत्येक आदत चार चरणों के लूप पर चलती है: संकेत (Cue), लालसा (Craving), प्रतिक्रिया (Response) और पुरस्कार (Reward)। लक्ष्य से अधिक महत्व अपनी दैनिक प्रणाली और पहचान को दें।',
        audioScript:
          'आइए एटॉमिक हैबिट्स के मुख्य सिद्धांत को सरल हिंदी में समझते हैं। हर दिन केवल एक प्रतिशत सुधार चक्रवृद्धि ब्याज की तरह काम करता है और साल भर में सैंतीस गुना परिणाम देता है। हर आदत चार चरणों के चक्र में चलती है: संकेत, लालसा, प्रतिक्रिया और पुरस्कार। असली बदलाव तब होता है जब आप केवल लक्ष्य नहीं, बल्कि अपनी पहचान बदलते हैं। अब साठ सेकंड में इसे अपने शब्दों में दोहराने का प्रयास करें।',
        takeaways: [
          'दैनिक 1% सुधार साल भर में लगभग 37 गुना चक्रवृद्धि परिणाम देता है।',
          'लक्ष्य दिशा दिखाता है, जबकि दैनिक प्रणाली वास्तविक प्रगति लाती है।',
          'आदत के चार चरण: संकेत, लालसा, प्रतिक्रिया और पुरस्कार।',
          'स्थायी परिवर्तन के लिए अपनी पहचान को केंद्र में रखें।',
        ],
        feynmanPrompt:
          'अपनी किसी एक आदत का उदाहरण देकर चार चरणों वाले आदत चक्र को अपने शब्दों में समझाएं।',
        engine: 'seed',
        updatedAt: Date.now() - 2 * DAY_MS,
      },
    },
    bestMastery: 72,
    lastPracticedAt: Date.now() - DAY_MS,
    createdAt: Date.now() - 4 * DAY_MS,
    offlineCachedAudioLangs: [],
  },
  {
    id: 'psychology-money-ch3',
    bookTitle: 'The Psychology of Money',
    author: 'Morgan Housel',
    chapterTitle: 'Enough, Compounding & Margin of Safety',
    chapterNumber: 2,
    accentHex: '#D97706',
    coverImage: '/src/assets/images/cover_psychology_money_1798297582671.jpg',
    readingMinutes: 7,
    sourceKind: 'seed',
    sourceText:
      'Doing well with money has little to do with how smart you are and a lot to do with how you behave. The hardest financial skill is getting the goalpost to stop moving — knowing what is enough prevents risking what you need for what you do not need. Warren Buffett built over ninety-five percent of his net worth after his sixty-fifth birthday: his real secret was time and compounding, not merely high annual returns. Wealth is what you do not see — the cars not bought and upgrades declined. Room for error, also called a margin of safety, lets you endure surprises so compounding stays uninterrupted.',
    keyConcepts: [
      {
        id: 'pm-c1',
        term: 'Behavior Over Intelligence',
        explanation: 'Financial success is driven more by calm, repeatable behavior than spreadsheet genius.',
        keywords: ['behavior', 'behave', 'smart', 'intelligence', 'emotion'],
      },
      {
        id: 'pm-c2',
        term: 'Defining Enough',
        explanation: 'Stop moving the goalpost so greed never forces you to risk essentials for luxuries.',
        keywords: ['enough', 'goalpost', 'greed', 'risk'],
      },
      {
        id: 'pm-c3',
        term: 'Time Drives Compounding',
        explanation: 'Uninterrupted decades matter more than chasing maximum returns for one year.',
        keywords: ['time', 'compound', 'buffett', 'decade', 'patience'],
      },
      {
        id: 'pm-c4',
        term: 'Margin of Safety',
        explanation: 'Holding buffer room for unexpected shocks keeps you invested and compounding intact.',
        keywords: ['margin of safety', 'room for error', 'buffer', 'surprise'],
      },
    ],
    translations: {
      'en-IN': {
        summary:
          'Personal finance is a behavior game, not a math exam. Knowing when you have "enough" stops reckless risk, while keeping a margin of safety lets compounding work quietly across decades.',
        audioScript:
          'In The Psychology of Money, Morgan Housel shows that wealth is mostly behavior. Over ninety-five percent of Warren Buffett’s net worth arrived after age sixty-five — his true edge was staying in the game for decades. The hardest skill is stopping your goalpost from moving. Once you define enough and keep a healthy margin of safety for surprises, compounding handles the heavy lifting. Now test your recall in the Dojo.',
        takeaways: [
          'Wealth is the money you keep and do not spend — rich is visible spending, wealth is hidden freedom.',
          'Define "enough" early so lifestyle creep never risks what you already have.',
          'Compounding rewards survival and patience far more than short-term brilliance.',
          'Always plan for your plan not going according to plan: build a margin of safety.',
        ],
        feynmanPrompt:
          'Explain why Warren Buffett’s age mattered more than his returns, and how a margin of safety protects compounding.',
        engine: 'seed',
        updatedAt: Date.now() - 3 * DAY_MS,
      },
      hinglish: {
        summary:
          'Paisa sambhalna maths se zyada behavior ka game hai. "Enough" ki definition clear rakhna zaroori hai taaki lalach mein zaroorat ki cheez risk na ho. Compounding ka asli jaadu lambe samay aur margin of safety se chalta hai.',
        audioScript:
          'The Psychology of Money ka sabse bada lesson: rich aur wealthy mein farak hota hai. Rich woh dikhta hai jo kharcha karta hai; wealth woh freedom hai jo dikhti nahi. Warren Buffett ki ninety-five percent wealth sixty-five ki age ke baad aayi — matlab secret sirf returns nahi, balki lambe time tak game mein tike rehna tha. Isliye buffer yaani margin of safety rakhein taaki koi jhatka compounding na tod paaye.',
        takeaways: [
          'Ameeri dikhti hai, lekin asli wealth woh hai jo aap kharch nahi karte.',
          '"Enough" fix karein taaki goalpost hamesha aage na bhaagta rahe.',
          'High return se zyada zaroori hai lambe samay tak invested rehna.',
          'Unexpected surprises ke liye hamesha margin of safety (emergency buffer) rakhein.',
        ],
        feynmanPrompt:
          'Rich aur wealthy ka farak aur margin of safety ki zaroorat apne words mein 60 seconds mein samjhao.',
        engine: 'seed',
        updatedAt: Date.now() - 3 * DAY_MS,
      },
      'hi-IN': {
        summary:
          'धन प्रबंधन गणित से अधिक व्यवहार का विषय है। पर्याप्त (Enough) की सीमा तय करने से अनावश्यक जोखिम से बचाव होता है, जबकि सुरक्षा मार्जिन चक्रवृद्धि को लंबे समय तक सुरक्षित रखता है।',
        audioScript:
          'द साइकोलॉजी ऑफ मनी सिखाती है कि असली दौलत वह है जो दिखाई नहीं देती। वॉरेन बफे की अधिकांश संपत्ति पैंसठ वर्ष की उम्र के बाद बनी — यानी असली ताकत धैर्य और समय है। इसलिए पर्याप्त की परिभाषा स्पष्ट रखें और कठिन समय के लिए सुरक्षा मार्जिन जरूर बनाए रखें।',
        takeaways: [
          'वित्तीय सफलता बुद्धिमत्ता से अधिक शांत व्यवहार पर निर्भर करती है।',
          'अनावश्यक जोखिम से बचने के लिए पर्याप्त की सीमा तय करें।',
          'चक्रवृद्धि की असली शक्ति लंबे समय तक टिके रहने से आती है।',
          'अनिश्चितताओं के लिए हमेशा सुरक्षा मार्जिन रखें।',
        ],
        feynmanPrompt:
          'चक्रवृद्धि में समय की भूमिका और सुरक्षा मार्जिन का महत्व अपने शब्दों में समझाएं।',
        engine: 'seed',
        updatedAt: Date.now() - 3 * DAY_MS,
      },
    },
    bestMastery: 0,
    createdAt: Date.now() - 3 * DAY_MS,
    offlineCachedAudioLangs: [],
  },
  {
    id: 'thinking-clearly-ch5',
    bookTitle: 'The Art of Thinking Clearly',
    author: 'Rolf Dobelli',
    chapterTitle: 'Survivorship, Sunk Cost & Confirmation Bias',
    chapterNumber: 3,
    accentHex: '#3B4CC0',
    coverImage: '/src/assets/images/cover_thinking_clearly_1798297582754.jpg',
    readingMinutes: 5,
    sourceKind: 'seed',
    sourceText:
      'Human intuition evolved for fast survival, not objective statistics. Survivorship bias happens when we study only winners and ignore the silent graveyard of failures who took the exact same risk. The sunk cost fallacy traps us in bad projects, investments, or books simply because we already spent time or money on them — rational decisions weigh only future costs and benefits. Confirmation bias acts like a mental filter, noticing evidence that agrees with our beliefs while dismissing disconfirming clues. Actively seek one credible counter-argument before every big decision.',
    keyConcepts: [
      {
        id: 'tc-c1',
        term: 'Survivorship Bias',
        explanation: 'Judging odds solely by visible winners while overlooking everyone who failed doing the same thing.',
        keywords: ['survivorship', 'winner', 'failure', 'graveyard', 'survivor'],
      },
      {
        id: 'tc-c2',
        term: 'Sunk Cost Fallacy',
        explanation: 'Continuing a failing effort only because past time or money is already spent and unrecoverable.',
        keywords: ['sunk cost', 'already spent', 'past', 'quit', 'future'],
      },
      {
        id: 'tc-c3',
        term: 'Confirmation Bias',
        explanation: 'Selectively seeking facts that validate existing beliefs while ignoring opposing evidence.',
        keywords: ['confirmation', 'belief', 'disconfirm', 'counter', 'evidence'],
      },
    ],
    translations: {
      'en-IN': {
        summary:
          'Smart people make predictable thinking errors. Spot Survivorship Bias by checking the failures, beat Sunk Cost Fallacy by weighing only future value, and disarm Confirmation Bias by hunting for one honest counter-argument.',
        audioScript:
          'Our brains love shortcuts, and shortcuts create blind spots. First, survivorship bias: when you see a college dropout billionaire, remember the thousands of dropouts who are invisible. Second, the sunk cost fallacy: money or hours already spent are gone, so decide based only on what happens next. Third, confirmation bias: our mind acts like a lawyer defending what we already believe. Before big decisions, ask what evidence would prove me wrong.',
        takeaways: [
          'Visit the "silent graveyard" of failures before copying a winner’s strategy.',
          'Past time and money are gone — judge every decision strictly by future cost vs. benefit.',
          'Actively seek disconfirming evidence to break out of confirmation echo chambers.',
        ],
        feynmanPrompt:
          'Give one everyday example each of survivorship bias, sunk cost fallacy, and confirmation bias.',
        engine: 'seed',
        updatedAt: Date.now() - DAY_MS,
      },
      hinglish: {
        summary:
          'Humara dimag shortcuts ke chakkar mein 3 common galtiyan karta hai: Survivorship bias (sirf winners dekhna), Sunk cost fallacy (purane kharche ke chakkar mein latke rehna), aur Confirmation bias (sirf apni baat support karne wale proof dhoondna).',
        audioScript:
          'The Art of Thinking Clearly ke teen golden filters yaad rakho. Pehla, survivorship bias: sirf unko mat dekho jo jeet gaye, un failures ko bhi check karo jo same risk lekar doob gaye. Doosra, sunk cost fallacy: jo time ya paisa kharch ho chuka woh wapas nahi aayega, isliye decision sirf future ke hisaab se lo. Teesra, confirmation bias: har bade decision se pehle ek solid counter-argument khud dhoondo.',
        takeaways: [
          'Winners ke saath failures ka data bhi check karein (Survivorship Bias).',
          'Jo spend ho chuka usko chhodo; sirf future value dekho (Sunk Cost Fallacy).',
          'Apni hi soch ko challenge karne wala ek proof zaroor dhoondo (Confirmation Bias).',
        ],
        feynmanPrompt:
          'In teeno biases (Survivorship, Sunk Cost, Confirmation) ko real-life examples ke saath samjhao.',
        engine: 'seed',
        updatedAt: Date.now() - DAY_MS,
      },
    },
    bestMastery: 0,
    createdAt: Date.now() - DAY_MS,
    offlineCachedAudioLangs: [],
  },
];

export function buildSeedFlashcards(now: number = Date.now()): Flashcard[] {
  return [
    createInitialFlashcard({
      id: 'fc-ah-1',
      chapterId: 'atomic-habits-ch1',
      front: 'What happens mathematically when you improve by 1% every day for a year?',
      back: '1.01^365 ≈ 37.78 — you end up nearly 37 times better through compounding.',
      conceptTerm: '1% Compounding',
      now: now - 10_000,
    }),
    createInitialFlashcard({
      id: 'fc-ah-2',
      chapterId: 'atomic-habits-ch1',
      front: 'Name the 4 stages of the Habit Loop in order.',
      back: 'Cue → Craving → Response → Reward.',
      conceptTerm: 'Habit Loop',
      now: now - 9_000,
    }),
    createInitialFlashcard({
      id: 'fc-ah-3',
      chapterId: 'atomic-habits-ch1',
      front: 'Why do systems outperform goals?',
      back: 'Goals describe outcomes you want once; systems are the repeatable daily processes that actually produce compounding results.',
      conceptTerm: 'Systems Over Goals',
      now: now - 8_000,
    }),
    createInitialFlashcard({
      id: 'fc-pm-1',
      chapterId: 'psychology-money-ch3',
      front: 'What is the real difference between being "rich" and being "wealthy"?',
      back: 'Rich is visible current spending; wealth is hidden income not spent that buys long-term freedom.',
      conceptTerm: 'Behavior Over Intelligence',
      now: now - 7_000,
    }),
    createInitialFlashcard({
      id: 'fc-pm-2',
      chapterId: 'psychology-money-ch3',
      front: 'Why does a Margin of Safety matter for compounding?',
      back: 'Buffer room lets you survive unexpected shocks without selling or interrupting decades of compounding.',
      conceptTerm: 'Margin of Safety',
      now: now - 6_000,
    }),
    createInitialFlashcard({
      id: 'fc-tc-1',
      chapterId: 'thinking-clearly-ch5',
      front: 'How do you spot and defeat the Sunk Cost Fallacy?',
      back: 'Ignore unrecoverable past time or money already spent — evaluate only future costs and future benefits.',
      conceptTerm: 'Sunk Cost Fallacy',
      now: now - 5_000,
    }),
    createInitialFlashcard({
      id: 'fc-tc-2',
      chapterId: 'thinking-clearly-ch5',
      front: 'What simple habit disarms Confirmation Bias?',
      back: 'Actively search for one credible counter-argument or disconfirming piece of evidence before deciding.',
      conceptTerm: 'Confirmation Bias',
      now: now - 4_000,
    }),
  ];
}
