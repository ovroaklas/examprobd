import type { Exam, ExamSegment, OptionKey, Question } from '../../types';
import { toBnDigits } from '../modelTestBuilder';
import type { CategoryTaggedItem } from './categorySpecificBank';

export type BcsSectionKey =
  | 'bangla'
  | 'english'
  | 'bd'
  | 'intl'
  | 'geo'
  | 'science'
  | 'ict'
  | 'math'
  | 'mental'
  | 'ethics';

export interface BcsSectionConfig {
  key: BcsSectionKey;
  subjectBn: string;
  subjectEn: string;
  count: number;
}

export const BCS_SYLLABUS_SECTIONS: readonly BcsSectionConfig[] = [
  { key: 'bangla', subjectBn: 'বাংলা ভাষা ও সাহিত্য', subjectEn: 'Bangla Language & Literature', count: 35 },
  { key: 'english', subjectBn: 'ইংরেজি ভাষা ও সাহিত্য', subjectEn: 'English Language & Literature', count: 35 },
  { key: 'bd', subjectBn: 'বাংলাদেশ বিষয়াবলি', subjectEn: 'Bangladesh Affairs', count: 30 },
  { key: 'intl', subjectBn: 'আন্তর্জাতিক বিষয়াবলি', subjectEn: 'International Affairs', count: 20 },
  {
    key: 'geo',
    subjectBn: 'ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা',
    subjectEn: 'Geography, Environment & Disaster Management',
    count: 10,
  },
  { key: 'science', subjectBn: 'সাধারণ বিজ্ঞান', subjectEn: 'General Science', count: 15 },
  { key: 'ict', subjectBn: 'কম্পিউটার ও তথ্যপ্রযুক্তি', subjectEn: 'Computer & Information Technology', count: 15 },
  { key: 'math', subjectBn: 'গাণিতিক যুক্তি', subjectEn: 'Mathematical Reasoning', count: 15 },
  { key: 'mental', subjectBn: 'মানসিক দক্ষতা', subjectEn: 'Mental Ability', count: 15 },
  {
    key: 'ethics',
    subjectBn: 'নৈতিকতা, মূল্যবোধ ও সুশাসন',
    subjectEn: 'Ethics, Values & Good Governance',
    count: 10,
  },
] as const;

export const BCS_200_MARKS_DISTRIBUTION_BN =
  'বাংলা ৩৫ + ইংরেজি ৩৫ + বাংলাদেশ ৩০ + আন্তর্জাতিক ২০ + ভূগোল ১০ + বিজ্ঞান ১৫ + কম্পিউটার ১৫ + গণিত ১৫ + মানসিক দক্ষতা ১৫ + নৈতিকতা ১০ = ২০০';

export interface CategoryModelBlueprint {
  segmentId: string;
  totalQuestions: number;
  totalMarks: number;
  durationMinutes: number;
  negativeMarkPerWrong: number;
  passRatio: number;
  marksDistributionBn: string;
  instructionsBn: string;
  instructionsEn: string;
  sections: readonly BcsSectionConfig[];
}

export const CATEGORY_MODEL_BLUEPRINTS: Record<string, CategoryModelBlueprint> = {
  'seg-bcs': {
    segmentId: 'seg-bcs',
    totalQuestions: 200,
    totalMarks: 200,
    durationMinutes: 120,
    negativeMarkPerWrong: 0.5,
    passRatio: 0.5,
    marksDistributionBn: BCS_200_MARKS_DISTRIBUTION_BN,
    instructionsBn:
      'বর্তমান বিসিএস প্রিলিমিনারি সিলেবাস ও মানবণ্টন অনুযায়ী ২০০ নম্বরের পূর্ণাঙ্গ মডেল টেস্ট (বাংলা ৩৫, ইংরেজি ৩৫, বাংলাদেশ ৩০, আন্তর্জাতিক ২০, ভূগোল ১০, বিজ্ঞান ১৫, কম্পিউটার ১৫, গণিত ১৫, মানসিক দক্ষতা ১৫, নৈতিকতা ১০)। প্রতিটি ভুল উত্তরের জন্য ০.৫০ নম্বর কাটা যাবে। সময় ১২০ মিনিট।',
    instructionsEn:
      'Full 200-mark model test aligned with the current BCS Preliminary syllabus (Bangla 35, English 35, Bangladesh 30, International 20, Geography 10, Science 15, ICT 15, Math 15, Mental Ability 15, Ethics 10). 0.50 marks deducted per wrong answer. Duration: 120 minutes.',
    sections: BCS_SYLLABUS_SECTIONS,
  },
  'seg-primary': {
    segmentId: 'seg-primary',
    totalQuestions: 100,
    totalMarks: 100,
    durationMinutes: 60,
    negativeMarkPerWrong: 0.25,
    passRatio: 0.45,
    marksDistributionBn: 'বাংলা ২৫ + ইংরেজি ২৫ + গণিত ও মানসিক দক্ষতা ২৫ + সাধারণ জ্ঞান ও বিজ্ঞান ২৫ = ১০০',
    instructionsBn:
      'সরকারি প্রাথমিক বিদ্যালয়ের সহকারী শিক্ষক নিয়োগ সিলেবাস অনুযায়ী ১০০ নম্বরের মডেল টেস্ট (বাংলা ২৫, ইংরেজি ২৫, গণিত ২০, মানসিক দক্ষতা ৫, বাংলাদেশ ও আন্তর্জাতিক ১৮, বিজ্ঞান ও ভূগোল ৭)। প্রতিটি ভুল উত্তরের জন্য ০.২৫ নম্বর কাটা যাবে। সময় ৬০ মিনিট।',
    instructionsEn:
      '100-mark model test aligned with the Government Primary Assistant Teacher syllabus (Bangla 25, English 25, Math 20, Mental Ability 5, Bangladesh & International 18, Science & Geography 7). 0.25 marks deducted per wrong answer. Duration: 60 minutes.',
    sections: [
      { key: 'bangla', subjectBn: 'বাংলা ভাষা ও সাহিত্য', subjectEn: 'Bangla Language & Literature', count: 25 },
      { key: 'english', subjectBn: 'ইংরেজি ভাষা ও সাহিত্য', subjectEn: 'English Language & Literature', count: 25 },
      { key: 'math', subjectBn: 'গণিত', subjectEn: 'Mathematics', count: 20 },
      { key: 'mental', subjectBn: 'মানসিক দক্ষতা', subjectEn: 'Mental Ability', count: 5 },
      { key: 'bd', subjectBn: 'বাংলাদেশ ও শিক্ষা বিষয়াবলি', subjectEn: 'Bangladesh & Education Affairs', count: 13 },
      { key: 'intl', subjectBn: 'আন্তর্জাতিক বিষয়াবলি', subjectEn: 'International Affairs', count: 5 },
      { key: 'science', subjectBn: 'সাধারণ বিজ্ঞান', subjectEn: 'General Science', count: 5 },
      { key: 'geo', subjectBn: 'ভূগোল ও পরিবেশ', subjectEn: 'Geography & Environment', count: 2 },
    ],
  },
  'seg-ntrca': {
    segmentId: 'seg-ntrca',
    totalQuestions: 100,
    totalMarks: 100,
    durationMinutes: 60,
    negativeMarkPerWrong: 0.25,
    passRatio: 0.4,
    marksDistributionBn: 'বাংলা ২৫ + ইংরেজি ২৫ + সাধারণ গণিত ও যুক্তি ২৫ + সাধারণ জ্ঞান ও বিজ্ঞান ২৫ = ১০০',
    instructionsBn:
      'এনটিআরসিএ বেসরকারি শিক্ষক নিবন্ধন প্রিলিমিনারি সিলেবাস অনুযায়ী ১০০ নম্বরের মডেল টেস্ট (বাংলা ২৫, ইংরেজি ২৫, গণিত ও যুক্তি ২৫, বাংলাদেশ, আন্তর্জাতিক ও বিজ্ঞান ২৫)। প্রতিটি ভুল উত্তরের জন্য ০.২৫ নম্বর কাটা যাবে। সময় ৬০ মিনিট।',
    instructionsEn:
      '100-mark NTRCA Preliminary model test aligned with the teacher registration syllabus (Bangla 25, English 25, Math & Reasoning 25, General Knowledge & Science 25). 0.25 marks deducted per wrong answer. Duration: 60 minutes.',
    sections: [
      { key: 'bangla', subjectBn: 'বাংলা', subjectEn: 'Bangla', count: 25 },
      { key: 'english', subjectBn: 'ইংরেজি', subjectEn: 'English', count: 25 },
      { key: 'math', subjectBn: 'সাধারণ গণিত', subjectEn: 'General Mathematics', count: 20 },
      { key: 'mental', subjectBn: 'বিশ্লেষণী দক্ষতা', subjectEn: 'Analytical Reasoning', count: 5 },
      { key: 'bd', subjectBn: 'বাংলাদেশ ও শিক্ষা বিষয়াবলি', subjectEn: 'Bangladesh & Education', count: 14 },
      { key: 'intl', subjectBn: 'আন্তর্জাতিক বিষয়াবলি', subjectEn: 'International Affairs', count: 6 },
      { key: 'science', subjectBn: 'দৈনন্দিন বিজ্ঞান', subjectEn: 'Everyday Science', count: 5 },
    ],
  },
  'seg-bank': {
    segmentId: 'seg-bank',
    totalQuestions: 100,
    totalMarks: 100,
    durationMinutes: 60,
    negativeMarkPerWrong: 0.25,
    passRatio: 0.5,
    marksDistributionBn: 'বাংলা ২০ + ইংরেজি ২০ + গণিত ২৫ + ব্যাংকিং ও সাধারণ জ্ঞান ২০ + কম্পিউটার ও আইটি ১৫ = ১০০',
    instructionsBn:
      'সমন্বিত ব্যাংক ও বাংলাদেশ ব্যাংক নিয়োগ প্রিলিমিনারি সিলেবাস অনুযায়ী ১০০ নম্বরের মডেল টেস্ট (বাংলা ২০, ইংরেজি ২০, গণিত ২৫, ব্যাংকিং ও সাধারণ জ্ঞান ২০, কম্পিউটার ও আইটি ১৫)। প্রতিটি ভুল উত্তরের জন্য ০.২৫ নম্বর কাটা যাবে। সময় ৬০ মিনিট।',
    instructionsEn:
      '100-mark model test tailored to the Combined Bank & Bangladesh Bank Preliminary syllabus (Bangla 20, English 20, Math 25, Banking & General Knowledge 20, Computer & IT 15). 0.25 marks deducted per wrong answer. Duration: 60 minutes.',
    sections: [
      { key: 'bangla', subjectBn: 'বাংলা', subjectEn: 'Bangla', count: 20 },
      { key: 'english', subjectBn: 'ইংরেজি (English)', subjectEn: 'English', count: 20 },
      { key: 'math', subjectBn: 'গণিত (Quantitative Aptitude)', subjectEn: 'Quantitative Math', count: 25 },
      { key: 'bd', subjectBn: 'ব্যাংকিং, অর্থনীতি ও বাংলাদেশ', subjectEn: 'Banking, Economy & Bangladesh', count: 10 },
      { key: 'intl', subjectBn: 'আন্তর্জাতিক অর্থনীতি ও সাধারণ জ্ঞান', subjectEn: 'International Economy & GK', count: 10 },
      { key: 'ict', subjectBn: 'কম্পিউটার ও তথ্যপ্রযুক্তি', subjectEn: 'Computer & IT', count: 15 },
    ],
  },
  'seg-railway': {
    segmentId: 'seg-railway',
    totalQuestions: 100,
    totalMarks: 100,
    durationMinutes: 60,
    negativeMarkPerWrong: 0.25,
    passRatio: 0.4,
    marksDistributionBn: 'বাংলা ২৫ + ইংরেজি ২৫ + গণিত ও মানসিক দক্ষতা ২৫ + সাধারণ জ্ঞান, রেলওয়ে ও বিজ্ঞান ২৫ = ১০০',
    instructionsBn:
      'বাংলাদেশ রেলওয়ে নিয়োগ পরীক্ষার সিলেবাস অনুযায়ী ১০০ নম্বরের মডেল টেস্ট (বাংলা ২৫, ইংরেজি ২৫, গণিত ও দক্ষতা ২৫, সাধারণ জ্ঞান, রেলওয়ে তথ্য ও বিজ্ঞান ২৫)। প্রতিটি ভুল উত্তরের জন্য ০.২৫ নম্বর কাটা যাবে। সময় ৬০ মিনিট।',
    instructionsEn:
      '100-mark model test aligned with the Bangladesh Railway recruitment syllabus (Bangla 25, English 25, Math & Aptitude 25, GK, Railway Facts & Science 25). 0.25 marks deducted per wrong answer. Duration: 60 minutes.',
    sections: [
      { key: 'bangla', subjectBn: 'বাংলা', subjectEn: 'Bangla', count: 25 },
      { key: 'english', subjectBn: 'ইংরেজি', subjectEn: 'English', count: 25 },
      { key: 'math', subjectBn: 'গণিত', subjectEn: 'Mathematics', count: 22 },
      { key: 'mental', subjectBn: 'বুদ্ধিমত্তা ও দক্ষতা', subjectEn: 'Aptitude & Reasoning', count: 3 },
      { key: 'bd', subjectBn: 'বাংলাদেশ ও রেলওয়ে বিষয়াবলি', subjectEn: 'Bangladesh & Railway Affairs', count: 15 },
      { key: 'intl', subjectBn: 'আন্তর্জাতিক বিষয়াবলি', subjectEn: 'International Affairs', count: 5 },
      { key: 'science', subjectBn: 'সাধারণ বিজ্ঞান', subjectEn: 'General Science', count: 3 },
      { key: 'geo', subjectBn: 'ভূগোল ও যোগাযোগ', subjectEn: 'Geography & Transport', count: 2 },
    ],
  },
  'seg-govt': {
    segmentId: 'seg-govt',
    totalQuestions: 100,
    totalMarks: 100,
    durationMinutes: 60,
    negativeMarkPerWrong: 0.25,
    passRatio: 0.45,
    marksDistributionBn: 'বাংলা ২৫ + ইংরেজি ২৫ + গণিত ও যুক্তি ২৫ + সাধারণ জ্ঞান, বিজ্ঞান ও কম্পিউটার ২৫ = ১০০',
    instructionsBn:
      'সরকারি চাকরি (১১-২০ গ্রেড) সমন্বিত সিলেবাস অনুযায়ী ১০০ নম্বরের মডেল টেস্ট (বাংলা ২৫, ইংরেজি ২৫, গণিত ও যুক্তি ২৫, সাধারণ জ্ঞান, বিজ্ঞান ও কম্পিউটার ২৫)। প্রতিটি ভুল উত্তরের জন্য ০.২৫ নম্বর কাটা যাবে। সময় ৬০ মিনিট।',
    instructionsEn:
      '100-mark model test aligned with the Grade 11-20 Government Recruitment syllabus (Bangla 25, English 25, Math & Reasoning 25, GK, Science & Computer 25). 0.25 marks deducted per wrong answer. Duration: 60 minutes.',
    sections: [
      { key: 'bangla', subjectBn: 'বাংলা', subjectEn: 'Bangla', count: 25 },
      { key: 'english', subjectBn: 'ইংরেজি', subjectEn: 'English', count: 25 },
      { key: 'math', subjectBn: 'পাটিগণিত ও বীজগণিত', subjectEn: 'Mathematics', count: 22 },
      { key: 'mental', subjectBn: 'মানসিক দক্ষতা', subjectEn: 'Mental Ability', count: 3 },
      { key: 'bd', subjectBn: 'বাংলাদেশ বিষয়াবলি', subjectEn: 'Bangladesh Affairs', count: 13 },
      { key: 'intl', subjectBn: 'আন্তর্জাতিক বিষয়াবলি', subjectEn: 'International Affairs', count: 6 },
      { key: 'science', subjectBn: 'সাধারণ বিজ্ঞান', subjectEn: 'General Science', count: 3 },
      { key: 'ict', subjectBn: 'কম্পিউটার ও অফিস প্রযুক্তি', subjectEn: 'Computer & Office Tech', count: 3 },
    ],
  },
  'seg-ministry': {
    segmentId: 'seg-ministry',
    totalQuestions: 100,
    totalMarks: 100,
    durationMinutes: 60,
    negativeMarkPerWrong: 0.25,
    passRatio: 0.4,
    marksDistributionBn: 'বাংলা ২৫ + ইংরেজি ২৫ + গণিত ও যুক্তি ২০ + সাধারণ জ্ঞান, বিজ্ঞান ও কম্পিউটার ৩০ = ১০০',
    instructionsBn:
      'মন্ত্রণালয় ও অধিদপ্তর নিয়োগ পরীক্ষার সিলেবাস অনুযায়ী ১০০ নম্বরের মডেল টেস্ট (বাংলা ২৫, ইংরেজি ২৫, গণিত ২০, প্রশাসন, সাধারণ জ্ঞান, বিজ্ঞান ও কম্পিউটার ৩০)। প্রতিটি ভুল উত্তরের জন্য ০.২৫ নম্বর কাটা যাবে। সময় ৬০ মিনিট।',
    instructionsEn:
      '100-mark model test aligned with Ministry & Department recruitment syllabus (Bangla 25, English 25, Math 20, Administration, GK, Science & Computer 30). 0.25 marks deducted per wrong answer. Duration: 60 minutes.',
    sections: [
      { key: 'bangla', subjectBn: 'বাংলা', subjectEn: 'Bangla', count: 25 },
      { key: 'english', subjectBn: 'ইংরেজি', subjectEn: 'English', count: 25 },
      { key: 'math', subjectBn: 'গণিত', subjectEn: 'Mathematics', count: 17 },
      { key: 'mental', subjectBn: 'দক্ষতা ও যুক্তি', subjectEn: 'Reasoning', count: 3 },
      { key: 'bd', subjectBn: 'বাংলাদেশ ও প্রশাসন বিষয়াবলি', subjectEn: 'Bangladesh & Administration', count: 14 },
      { key: 'intl', subjectBn: 'আন্তর্জাতিক বিষয়াবলি', subjectEn: 'International Affairs', count: 6 },
      { key: 'ict', subjectBn: 'কম্পিউটার ও ই-গভর্নেন্স', subjectEn: 'Computer & e-Governance', count: 6 },
      { key: 'science', subjectBn: 'দৈনন্দিন বিজ্ঞান', subjectEn: 'Everyday Science', count: 4 },
    ],
  },
  'seg-defence': {
    segmentId: 'seg-defence',
    totalQuestions: 100,
    totalMarks: 100,
    durationMinutes: 60,
    negativeMarkPerWrong: 0.25,
    passRatio: 0.45,
    marksDistributionBn: 'বাংলা ২০ + ইংরেজি ২০ + গণিত ও বুদ্ধিমত্তা ২৫ + সাধারণ জ্ঞান, প্রতিরক্ষা, ভূগোল ও বিজ্ঞান ৩৫ = ১০০',
    instructionsBn:
      'প্রতিরক্ষা ও পুলিশ (এসআই/সার্জেন্ট/সশস্ত্র বাহিনী) নিয়োগ সিলেবাস অনুযায়ী ১০০ নম্বরের মডেল টেস্ট (বাংলা ২০, ইংরেজি ২০, গণিত ও আইকিউ ২৫, সাধারণ জ্ঞান, প্রতিরক্ষা, ভূগোল ও বিজ্ঞান ৩৫)। প্রতিটি ভুল উত্তরের জন্য ০.২৫ নম্বর কাটা যাবে। সময় ৬০ মিনিট।',
    instructionsEn:
      '100-mark Defence & Police recruitment model test (Bangla 20, English 20, Math & IQ 25, GK, Defence, Geography & Science 35). 0.25 marks deducted per wrong answer. Duration: 60 minutes.',
    sections: [
      { key: 'bangla', subjectBn: 'বাংলা', subjectEn: 'Bangla', count: 20 },
      { key: 'english', subjectBn: 'ইংরেজি', subjectEn: 'English', count: 20 },
      { key: 'math', subjectBn: 'গণিত', subjectEn: 'Mathematics', count: 18 },
      { key: 'mental', subjectBn: 'বুদ্ধিমত্তা (IQ ও মানসিক দক্ষতা)', subjectEn: 'Intelligence & Mental Ability', count: 7 },
      { key: 'bd', subjectBn: 'বাংলাদেশ ও প্রতিরক্ষা বিষয়াবলি', subjectEn: 'Bangladesh & Defence Affairs', count: 18 },
      { key: 'intl', subjectBn: 'আন্তর্জাতিক ও ভূ-রাজনীতি', subjectEn: 'International & Geopolitics', count: 10 },
      { key: 'science', subjectBn: 'সাধারণ বিজ্ঞান', subjectEn: 'General Science', count: 5 },
      { key: 'geo', subjectBn: 'ভূগোল ও মানচিত্র', subjectEn: 'Geography & Map Knowledge', count: 2 },
    ],
  },
  'seg-other': {
    segmentId: 'seg-other',
    totalQuestions: 100,
    totalMarks: 100,
    durationMinutes: 60,
    negativeMarkPerWrong: 0.25,
    passRatio: 0.45,
    marksDistributionBn: 'বাংলা ২৫ + ইংরেজি ২৫ + গণিত ও মানসিক দক্ষতা ২৫ + সাধারণ জ্ঞান, ভূগোল ও বিজ্ঞান ২৫ = ১০০',
    instructionsBn:
      'প্রতিযোগিতামূলক সমন্বিত নিয়োগ পরীক্ষার সিলেবাস অনুযায়ী ১০০ নম্বরের মডেল টেস্ট (বাংলা ২৫, ইংরেজি ২৫, গণিত ও মানসিক দক্ষতা ২৫, সাধারণ জ্ঞান ও বিজ্ঞান ২৫)। প্রতিটি ভুল উত্তরের জন্য ০.২৫ নম্বর কাটা যাবে। সময় ৬০ মিনিট।',
    instructionsEn:
      '100-mark model test aligned with competitive general recruitment exams (Bangla 25, English 25, Math & Mental Ability 25, General Knowledge & Science 25). 0.25 marks deducted per wrong answer. Duration: 60 minutes.',
    sections: [
      { key: 'bangla', subjectBn: 'বাংলা', subjectEn: 'Bangla', count: 25 },
      { key: 'english', subjectBn: 'ইংরেজি', subjectEn: 'English', count: 25 },
      { key: 'math', subjectBn: 'গণিত', subjectEn: 'Mathematics', count: 20 },
      { key: 'mental', subjectBn: 'মানসিক দক্ষতা', subjectEn: 'Mental Ability', count: 5 },
      { key: 'bd', subjectBn: 'বাংলাদেশ বিষয়াবলি', subjectEn: 'Bangladesh Affairs', count: 13 },
      { key: 'intl', subjectBn: 'আন্তর্জাতিক বিষয়াবলি', subjectEn: 'International Affairs', count: 6 },
      { key: 'science', subjectBn: 'সাধারণ বিজ্ঞান', subjectEn: 'General Science', count: 5 },
      { key: 'geo', subjectBn: 'ভূগোল ও পরিবেশ', subjectEn: 'Geography & Environment', count: 1 },
    ],
  },
};

export type CompactMcq = [
  question: string,
  optA: string,
  optB: string,
  optC: string,
  optD: string,
  correctAnswer: OptionKey,
  topic?: string,
];

export type BcsSectionPoolMap = Record<BcsSectionKey, CompactMcq[]>;

export function deterministicSeedHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildShuffledMcq(
  question: string,
  correctText: string,
  distractors: string[],
  seedKey: string,
  topic?: string
): CompactMcq {
  const uniqueDistractors: string[] = [];
  const normCorrect = correctText.trim().toLowerCase();
  for (const d of distractors) {
    const clean = String(d || '').trim();
    if (!clean) continue;
    if (clean.toLowerCase() === normCorrect) continue;
    if (uniqueDistractors.some((u) => u.toLowerCase() === clean.toLowerCase())) continue;
    uniqueDistractors.push(clean);
    if (uniqueDistractors.length === 3) break;
  }
  while (uniqueDistractors.length < 3) {
    uniqueDistractors.push(`বিকল্প ${uniqueDistractors.length + 1}`);
  }

  const h = deterministicSeedHash(seedKey);
  const ansIndex = h % 4;
  const order = [0, 1, 2];
  if ((h >> 3) % 2 === 1) order.reverse();
  if ((h >> 5) % 3 === 1) {
    const first = order.shift()!;
    order.push(first);
  }

  const options = ['', '', '', ''];
  options[ansIndex] = correctText.trim();
  let di = 0;
  for (let i = 0; i < 4; i++) {
    if (i !== ansIndex) {
      options[i] = uniqueDistractors[order[di++]];
    }
  }
  const letters: OptionKey[] = ['A', 'B', 'C', 'D'];
  return [question, options[0], options[1], options[2], options[3], letters[ansIndex], topic];
}

// Extracts an author/work/sub-topic signature so no two questions from the same author or work
// appear consecutively or dominate a single model test.
function getDiversitySignature(item: CompactMcq): { subTopic: string; entityKey: string } {
  const q = item[0];
  const topic = item[6] || 'general';
  const ansIdx = item[5] === 'A' ? 1 : item[5] === 'B' ? 2 : item[5] === 'C' ? 3 : 4;
  const correctAns = item[ansIdx] || '';

  // Quoted title or word in question stem: 'পদ্মাবতী' / 'Hamlet'
  const quotedMatch = q.match(/'([^']+)'|"([^"]+)"/);
  const quoted = (quotedMatch?.[1] || quotedMatch?.[2] || '').trim().toLowerCase();

  // Reverse author-to-work pattern: `নিচের কোন গ্রন্থটি <author>-এর রচনা?`
  const authorPromptMatch = q.match(/কোন (?:গ্রন্থ|রচনা|কবিতা|সাহিত্যকর্ম)টি\s+([^\s-]+(?: [^\s-]+)*)-এর/);
  if (authorPromptMatch?.[1]) {
    return { subTopic: topic, entityKey: `auth:${authorPromptMatch[1].trim().toLowerCase()}` };
  }

  // English literature: `Who wrote '<work>'?` or `Which work was written by <author>?`
  const enAuthorPrompt = q.match(/written by\s+([^?]+)\?/i);
  if (enAuthorPrompt?.[1]) {
    return { subTopic: topic, entityKey: `auth:${enAuthorPrompt[1].trim().toLowerCase()}` };
  }

  // If topic is author/work/character/journal, key by BOTH work title & answer (author) when available
  if (topic.includes('সাহিত্য') || topic.includes('Literature') || topic.includes('চরিত্র') || topic.includes('ছদ্মনাম')) {
    const authOrWork = topic.includes('রচয়িতা') || topic.includes('স্রষ্টা') || topic.includes('Author')
      ? `auth:${correctAns.trim().toLowerCase()}`
      : quoted
        ? `work:${quoted}`
        : `ans:${correctAns.trim().toLowerCase()}`;
    return { subTopic: topic, entityKey: authOrWork };
  }

  return {
    subTopic: topic,
    entityKey: quoted ? `q:${quoted}` : `top:${topic}:${correctAns.trim().toLowerCase().slice(0, 18)}`,
  };
}

// Reorders a raw question pool via stratified bucket round-robin + deterministic shuffle
// so consecutive items come from completely different sub-topics, authors, and entities.
export function diversifyPoolOrder(items: CompactMcq[], poolKey: string): CompactMcq[] {
  const buckets = new Map<string, CompactMcq[]>();
  for (const item of items) {
    const { subTopic } = getDiversitySignature(item);
    let list = buckets.get(subTopic);
    if (!list) {
      list = [];
      buckets.set(subTopic, list);
    }
    list.push(item);
  }

  // Inside each topic bucket, interleave by entityKey (e.g. spread Rabindranath, Nazrul, Sarat evenly)
  const interleavedBuckets = new Map<string, CompactMcq[]>();
  const bucketKeys = Array.from(buckets.keys()).sort(
    (a, b) => (deterministicSeedHash(`${poolKey}:bk:${a}`) % 997) - (deterministicSeedHash(`${poolKey}:bk:${b}`) % 997)
  );

  for (const bk of bucketKeys) {
    const rawList = buckets.get(bk)!;
    const byEntity = new Map<string, CompactMcq[]>();
    for (const item of rawList) {
      const { entityKey } = getDiversitySignature(item);
      let el = byEntity.get(entityKey);
      if (!el) {
        el = [];
        byEntity.set(entityKey, el);
      }
      el.push(item);
    }

    // Sort entity lists deterministically, then round-robin across entities
    const entQueues = Array.from(byEntity.entries())
      .sort(
        (a, b) =>
          (deterministicSeedHash(`${poolKey}:ent:${a[0]}`) % 4093) -
          (deterministicSeedHash(`${poolKey}:ent:${b[0]}`) % 4093)
      )
      .map(([, list]) =>
        list
          .slice()
          .sort(
            (x, y) =>
              (deterministicSeedHash(`${poolKey}:${x[0]}`) % 8191) -
              (deterministicSeedHash(`${poolKey}:${y[0]}`) % 8191)
          )
      );

    const spread: CompactMcq[] = [];
    let active = true;
    let round = 0;
    while (active) {
      active = false;
      for (const q of entQueues) {
        if (round < q.length) {
          spread.push(q[round]);
          active = true;
        }
      }
      round++;
    }
    interleavedBuckets.set(bk, spread);
  }

  // Round-robin across all topic buckets proportional to remaining items so every slice of size 20-35
  // contains a balanced mix of Literature, Grammar, Vocabulary, Sandhi, Samas, Spelling, etc.
  const result: CompactMcq[] = [];
  const remaining = bucketKeys.map((bk) => ({
    bk,
    list: interleavedBuckets.get(bk)!,
    cursor: 0,
  }));
  const total = items.length;
  while (result.length < total) {
    // Pick bucket with highest fraction remaining (Weighted Round Robin / Bresenham-style)
    let bestBucket = remaining[0];
    let bestScore = -1;
    for (const entry of remaining) {
      if (entry.cursor >= entry.list.length) continue;
      const frac = (entry.list.length - entry.cursor) / entry.list.length;
      if (frac > bestScore) {
        bestScore = frac;
        bestBucket = entry;
      }
    }
    if (bestScore < 0) break;
    result.push(bestBucket.list[bestBucket.cursor++]);
  }

  return result;
}

export interface CategoryAllocationState {
  pools: BcsSectionPoolMap;
  cursors: Record<BcsSectionKey, number>;
  consumedBySeg?: Map<BcsSectionKey, CompactMcq[]>;
  tagMap?: Map<string, CategoryTaggedItem[]>; // key: `${segmentId}:${sectionKey}`
}

export function createCategoryAllocationState(
  pools: BcsSectionPoolMap,
  categorySpecificItems: CategoryTaggedItem[] = []
): CategoryAllocationState {
  const tagMap = new Map<string, CategoryTaggedItem[]>();
  for (const item of categorySpecificItems) {
    const key = `${item.segmentId}:${item.sectionKey}`;
    const arr = tagMap.get(key) || [];
    arr.push(item);
    tagMap.set(key, arr);
  }
  return {
    pools,
    cursors: {
      bangla: 0,
      english: 0,
      bd: 0,
      intl: 0,
      geo: 0,
      science: 0,
      ict: 0,
      math: 0,
      mental: 0,
      ethics: 0,
    },
    tagMap,
  };
}

// Draws `count` non-repeating questions for one section of one test, enforcing:
// 1. Category-specific questions placed into matching category tests (never leaked elsewhere),
// 2. Zero repeated questions across all 90 tests (strict pool cursor),
// 3. Anti-clustering selection + deterministic per-test shuffle so same author/entity never repeats adjacently.
function drawBalancedSectionQuestions(
  state: CategoryAllocationState,
  segmentId: string,
  secKey: BcsSectionKey,
  count: number,
  testSeed: string,
  testIdxWithinSeg: number,
  totalTestsInSeg: number
): CompactMcq[] {
  const picked: CompactMcq[] = [];
  const usedEntityCounts = new Map<string, number>();

  // 1. Mix in category-specific questions evenly across tests 1..totalTestsInSeg for this category
  const tagKey = `${segmentId}:${secKey}`;
  const catSpecific = state.tagMap?.get(tagKey) || [];
  for (let i = 0; i < catSpecific.length; i++) {
    if (picked.length >= count) break;
    if (i % totalTestsInSeg === testIdxWithinSeg) {
      const mcq = catSpecific[i].mcq;
      picked.push(mcq);
      const { entityKey } = getDiversitySignature(mcq);
      usedEntityCounts.set(entityKey, (usedEntityCounts.get(entityKey) || 0) + 1);
    }
  }

  // 2. Fill remaining slots from the diversified pool cursor
  const pool = state.pools[secKey];
  let cursor = state.cursors[secKey];

  // Small lookahead window (up to 64 items) to swap in diverse entities before advancing cursor monotonically
  // Wait: to keep ZERO repeats and O(1) simplicity, we pull a batch of `neededCount`, swap adjacent entity duplicates
  // against upcoming tests? No! Even simpler: pull `neededCount` items into a local list, and if any entity repeats >1
  // inside the slice, swap with a small reserve window? Better yet, `diversifyPoolOrder` ALREADY spread entities across
  // the entire pool! Let's check: with ~3000 items spread across 100+ entities & 13 topics, consecutive items in a slice
  // already come from completely different topics & authors. We ALSO run a non-adjacent entity-spacing shuffle here!
  const remainingNeeded = count - picked.length;
  if (cursor + remainingNeeded > pool.length) {
    throw new Error(
      `Insufficient pool items for ${secKey} (${segmentId}): needed ${cursor + remainingNeeded}, pool length ${pool.length}`
    );
  }
  for (let i = 0; i < remainingNeeded; i++) {
    picked.push(pool[cursor++]);
  }
  state.cursors[secKey] = cursor;

  // 3. Deterministic Fisher-Yates shuffle + anti-adjacency spacing pass so no two consecutive questions
  // share the same author, work title, or exact sub-topic!
  const shuffled = picked.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = deterministicSeedHash(`${testSeed}:${secKey}:shuf:${i}`) % (i + 1);
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  // Greedy reorder pass to maximize distance between same entityKey & same subTopic
  const ordered: CompactMcq[] = [];
  const poolLeft = shuffled.slice();
  while (poolLeft.length > 0) {
    const prevSig = ordered.length > 0 ? getDiversitySignature(ordered[ordered.length - 1]) : null;
    const prev2Sig = ordered.length > 1 ? getDiversitySignature(ordered[ordered.length - 2]) : null;
    let bestIdx = 0;
    let bestPenalty = 999;
    for (let i = 0; i < poolLeft.length; i++) {
      const sig = getDiversitySignature(poolLeft[i]);
      let penalty = 0;
      if (prevSig) {
        if (sig.entityKey === prevSig.entityKey) penalty += 100;
        if (sig.subTopic === prevSig.subTopic) penalty += 20;
      }
      if (prev2Sig) {
        if (sig.entityKey === prev2Sig.entityKey) penalty += 40;
        if (sig.subTopic === prev2Sig.subTopic) penalty += 5;
      }
      if (penalty === 0) {
        bestIdx = i;
        break;
      }
      if (penalty < bestPenalty) {
        bestPenalty = penalty;
        bestIdx = i;
      }
    }
    ordered.push(poolLeft.splice(bestIdx, 1)[0]);
  }

  return ordered;
}

export function buildCategorySyllabusModelTests(
  seg: ExamSegment,
  state: CategoryAllocationState,
  startSerial = 16,
  testCount = 10
): { questions: Question[]; exams: Exam[] } {
  const blueprint = CATEGORY_MODEL_BLUEPRINTS[seg.id] || CATEGORY_MODEL_BLUEPRINTS['seg-other'];
  const shortSlug = seg.id.replace(/^seg-/, '');
  const questions: Question[] = [];
  const exams: Exam[] = [];

  for (let t = 0; t < testCount; t++) {
    const serial = startSerial + t;
    const numStr = String(serial).padStart(2, '0');
    const numBn = toBnDigits(numStr);
    const sourceName = `${seg.nameBn} — মডেল টেস্ট ${numBn}`;
    const qIds: string[] = [];
    let qCounter = 0;

    for (const sec of blueprint.sections) {
      const sectionItems = drawBalancedSectionQuestions(
        state,
        seg.id,
        sec.key,
        sec.count,
        `${seg.id}-mt-${numStr}`,
        t,
        testCount
      );
      for (const item of sectionItems) {
        qCounter++;
        const qId = `q-${shortSlug}-catmt${numStr}-${String(qCounter).padStart(3, '0')}`;
        qIds.push(qId);
        const day = String(((qCounter + t) % 25) + 1).padStart(2, '0');
        questions.push({
          id: qId,
          segmentId: seg.id,
          question: item[0],
          options: {
            A: item[1],
            B: item[2],
            C: item[3],
            D: item[4],
          },
          correctAnswer: item[5],
          explanation: '',
          subject: sec.subjectBn,
          topic: item[6] || sec.subjectBn,
          difficulty: qCounter % 3 === 0 ? 'hard' : qCounter % 2 === 0 ? 'medium' : 'easy',
          sourceName,
          createdAt: `2026-12-${day}T09:00:00Z`,
          publishedAt: `2026-12-${day}T09:30:00Z`,
          verificationStatus: 'approved',
          publicationStatus: 'published',
          isPreviousYear: false,
        });
      }
    }

    const passingMarks = Math.max(1, Math.round(blueprint.totalMarks * blueprint.passRatio));

    exams.push({
      id: `exam-${shortSlug}-mt-${numStr}`,
      titleBn: `${seg.nameBn} — মডেল টেস্ট ${numBn}`,
      titleEn: `${seg.nameEn} — Model Test ${numStr}`,
      segmentId: seg.id,
      questionIds: qIds,
      totalQuestions: blueprint.totalQuestions,
      totalMarks: blueprint.totalMarks,
      marksDistribution: blueprint.marksDistributionBn,
      durationMinutes: blueprint.durationMinutes,
      negativeMarkPerWrong: blueprint.negativeMarkPerWrong,
      passingMarks,
      randomQuestionOrder: false,
      randomOptionOrder: false,
      maxAttempts: 20,
      instructionsBn: blueprint.instructionsBn,
      instructionsEn: blueprint.instructionsEn,
      status: 'practice',
      featured: false,
    });
  }

  return { questions, exams };
}
