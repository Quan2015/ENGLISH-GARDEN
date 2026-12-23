import { CROPS } from './items';
import { VOCAB_LIBRARY } from './englishData';
import { CropId } from '../types/game';

export type QuizFormat = 'mcq' | 'essay';

export interface ActionQuizQuestion {
  id: string;
  format: QuizFormat;
  direction: 'en_to_vi' | 'vi_to_en' | 'fill_blank';
  badge: string;
  prompt: string;
  ipa?: string;
  hint?: string;
  options?: string[]; // Present when format === 'mcq'
  correctAnswer: string;
  acceptedAnswers?: string[]; // For essay local grading
  explanation: string;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function checkEssayLocally(input: string, q: ActionQuizQuestion): boolean {
  const normInput = normalizeText(input);
  if (!normInput) return false;
  const targets = [q.correctAnswer, ...(q.acceptedAnswers || [])].map(normalizeText);
  return targets.includes(normInput);
}

export function generateHarvestQuiz(cropId: CropId): ActionQuizQuestion {
  const crop = CROPS[cropId];
  const isMcq = Math.random() < 0.55; // Mix MCQ & Open-Ended
  const otherCrops = Object.values(CROPS).filter((c) => c.id !== crop.id);
  const pickWrong = (count: number) => shuffle(otherCrops).slice(0, count);

  if (isMcq) {
    const askVi = Math.random() < 0.5;
    if (askVi) {
      const distractors = pickWrong(3).map((c) => c.vietnamese);
      return {
        id: `hq_${Date.now()}_mcq_vi`,
        format: 'mcq',
        direction: 'en_to_vi',
        badge: 'Trắc nghiệm · Multiple Choice',
        prompt: `What does "${crop.name}" mean in Vietnamese?`,
        ipa: crop.ipa,
        options: shuffle([crop.vietnamese, ...distractors]),
        correctAnswer: crop.vietnamese,
        explanation: `${crop.name} ${crop.ipa} = ${crop.vietnamese}.`,
      };
    } else {
      const distractors = pickWrong(3).map((c) => c.name);
      return {
        id: `hq_${Date.now()}_mcq_en`,
        format: 'mcq',
        direction: 'vi_to_en',
        badge: 'Trắc nghiệm · Multiple Choice',
        prompt: `"${crop.vietnamese}" trong tiếng Anh là gì?`,
        options: shuffle([crop.name, ...distractors]),
        correctAnswer: crop.name,
        explanation: `${crop.vietnamese} = ${crop.name} ${crop.ipa}.`,
      };
    }
  }

  // Open-Ended (Tự luận)
  const askEnglishWord = Math.random() < 0.6;
  if (askEnglishWord) {
    return {
      id: `hq_${Date.now()}_essay_en`,
      format: 'essay',
      direction: 'vi_to_en',
      badge: 'Tự luận · Open-Ended',
      prompt: `Write the English name for "${crop.vietnamese}" to harvest it!`,
      hint: `Starts with "${crop.name.slice(0, 1)}" (${crop.name.length} letters)`,
      correctAnswer: crop.name,
      acceptedAnswers: [crop.name, crop.id.replace('_', ' ')],
      explanation: `${crop.vietnamese} in English is "${crop.name}" ${crop.ipa}.`,
    };
  }

  return {
    id: `hq_${Date.now()}_essay_vi`,
    format: 'essay',
    direction: 'en_to_vi',
    badge: 'Tự luận · Open-Ended',
    prompt: `Translate "${crop.name}" into Vietnamese:`,
    ipa: crop.ipa,
    hint: 'A crop growing in your garden',
    correctAnswer: crop.vietnamese,
    acceptedAnswers: [crop.vietnamese],
    explanation: `"${crop.name}" ${crop.ipa} means "${crop.vietnamese}".`,
  };
}

export function generateExpandGardenQuiz(targetTier: number): ActionQuizQuestion {
  const isMcq = Math.random() < 0.5; // 50% Multiple Choice, 50% Open-Ended
  const pool = VOCAB_LIBRARY.filter((w) =>
    targetTier <= 2 ? w.level === 'Beginner' || w.level === 'Elementary' : true
  );
  const chosen = pool[Math.floor(Math.random() * pool.length)] || VOCAB_LIBRARY[0];
  const distractors = shuffle(VOCAB_LIBRARY.filter((w) => w.id !== chosen.id)).slice(0, 3);

  if (isMcq) {
    const modeRoll = Math.random();
    if (modeRoll < 0.5) {
      return {
        id: `eq_${Date.now()}_mcq_meaning`,
        format: 'mcq',
        direction: 'en_to_vi',
        badge: 'Trắc nghiệm · Multiple Choice',
        prompt: `What is the Vietnamese meaning of "${chosen.word}"?`,
        ipa: chosen.ipa,
        options: shuffle([chosen.vietnamese, ...distractors.map((d) => d.vietnamese)]),
        correctAnswer: chosen.vietnamese,
        explanation: `${chosen.word} ${chosen.ipa} = ${chosen.vietnamese}. Ex: "${chosen.example}"`,
      };
    }

    // Fill-in-the-blank MCQ using example sentence
    const regex = new RegExp(`\\b${chosen.word}\\b`, 'i');
    const blanked = regex.test(chosen.example) ? chosen.example.replace(regex, '______') : '';
    if (blanked) {
      return {
        id: `eq_${Date.now()}_mcq_blank`,
        format: 'mcq',
        direction: 'fill_blank',
        badge: 'Trắc nghiệm · Fill in the Blank',
        prompt: `Choose the best word to complete the sentence:\n"${blanked}"`,
        hint: chosen.exampleVi,
        options: shuffle([chosen.word, ...distractors.map((d) => d.word)]),
        correctAnswer: chosen.word,
        explanation: `Full sentence: "${chosen.example}" (${chosen.exampleVi})`,
      };
    }

    return {
      id: `eq_${Date.now()}_mcq_en`,
      format: 'mcq',
      direction: 'vi_to_en',
      badge: 'Trắc nghiệm · Multiple Choice',
      prompt: `Từ "${chosen.vietnamese}" trong tiếng Anh là gì?`,
      options: shuffle([chosen.word, ...distractors.map((d) => d.word)]),
      correctAnswer: chosen.word,
      explanation: `${chosen.vietnamese} = ${chosen.word} ${chosen.ipa}.`,
    };
  }

  // Open-Ended (Tự luận) — sentence translation OR word typing
  if (Math.random() < 0.5 && chosen.example) {
    return {
      id: `eq_${Date.now()}_essay_sentence`,
      format: 'essay',
      direction: 'en_to_vi',
      badge: 'Tự luận · Sentence Translation',
      prompt: `Translate this sentence into Vietnamese:\n"${chosen.example}"`,
      ipa: `${chosen.word}: ${chosen.ipa}`,
      hint: `${chosen.word} = ${chosen.vietnamese}`,
      correctAnswer: chosen.exampleVi,
      acceptedAnswers: [chosen.exampleVi],
      explanation: `Suggested translation: "${chosen.exampleVi}"`,
    };
  }

  return {
    id: `eq_${Date.now()}_essay_word`,
    format: 'essay',
    direction: 'vi_to_en',
    badge: 'Tự luận · Open-Ended',
    prompt: `Type the English word for "${chosen.vietnamese}":`,
    hint: `Starts with "${chosen.word.slice(0, 1)}" (${chosen.word.length} letters) · ${chosen.exampleVi}`,
    correctAnswer: chosen.word,
    acceptedAnswers: [chosen.word],
    explanation: `"${chosen.vietnamese}" = "${chosen.word}" ${chosen.ipa}. Ex: ${chosen.example}`,
  };
}
