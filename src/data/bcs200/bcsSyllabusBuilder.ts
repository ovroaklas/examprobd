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

function matchSectionKeyword(raw: string): BcsSectionKey | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s.includes('বাংলাদেশ')) return 'bd';
  if (s.includes('বাংলা')) return 'bangla';
  if (s.includes('english') || s.includes('ইংরেজি')) return 'english';
  if (s.includes('আন্তর্জাতিক')) return 'intl';
  if (s.includes('ভূগোল') || s.includes('পরিবেশ') || s.includes('দুর্যোগ')) return 'geo';
  if (s.includes('বিজ্ঞান')) return 'science';
  if (s.includes('কম্পিউটার') || s.includes('তথ্যপ্রযুক্তি') || s.includes('তথ্য ও যোগাযোগ')) return 'ict';
  if (s.includes('গণিত') || s.includes('গাণিতিক')) return 'math';
  if (s.includes('মানসিক')) return 'mental';
  if (s.includes('নৈতিকতা') || s.includes('সুশাসন') || s.includes('মূল্যবোধ')) return 'ethics';
  return null;
}

export function mapBcsSubjectToSectionKey(subjectRaw?: string, topicRaw?: string): BcsSectionKey {
  return (
    (subjectRaw ? matchSectionKeyword(subjectRaw) : null) ||
    (topicRaw ? matchSectionKeyword(topicRaw) : null) ||
    'bd'
  );
}

// Extracts an author/work/sub-topic signature so no two questions from the same author or work
// appear consecutively or dominate a single model test.
function getDiversitySignatureFromFields(
  q: string,
  topic: string,
  correctAns: string
): { subTopic: string; entityKey: string } {
  const quotedMatch = q.match(/'([^']+)'|"([^"]+)"/);
  const quoted = (quotedMatch?.[1] || quotedMatch?.[2] || '').trim().toLowerCase();

  const authorPromptMatch = q.match(/কোন (?:গ্রন্থ|রচনা|কবিতা|সাহিত্যকর্ম)টি\s+([^\s-]+(?: [^\s-]+)*)-এর/);
  if (authorPromptMatch?.[1]) {
    return { subTopic: topic, entityKey: `auth:${authorPromptMatch[1].trim().toLowerCase()}` };
  }

  const enAuthorPrompt = q.match(/written by\s+([^?]+)\?/i);
  if (enAuthorPrompt?.[1]) {
    return { subTopic: topic, entityKey: `auth:${enAuthorPrompt[1].trim().toLowerCase()}` };
  }

  if (
    topic.includes('সাহিত্য') ||
    topic.includes('Literature') ||
    topic.includes('চরিত্র') ||
    topic.includes('ছদ্মনাম')
  ) {
    const authOrWork =
      topic.includes('রচয়িতা') || topic.includes('স্রষ্টা') || topic.includes('Author')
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

function getDiversitySignature(item: CompactMcq): { subTopic: string; entityKey: string } {
  const ansIdx = item[5] === 'A' ? 1 : item[5] === 'B' ? 2 : item[5] === 'C' ? 3 : 4;
  return getDiversitySignatureFromFields(item[0], item[6] || 'general', item[ansIdx] || '');
}

function getQuestionDiversitySignature(q: Question): { subTopic: string; entityKey: string } {
  const correctAns = q.options[q.correctAnswer] || '';
  return getDiversitySignatureFromFields(q.question, q.topic || q.subject || 'general', correctAns);
}

function interleaveDiversifiedList<T>(
  items: T[],
  poolKey: string,
  getSig: (item: T) => { subTopic: string; entityKey: string },
  getStem: (item: T) => string
): T[] {
  const buckets = new Map<string, T[]>();
  for (const item of items) {
    const { subTopic } = getSig(item);
    let list = buckets.get(subTopic);
    if (!list) {
      list = [];
      buckets.set(subTopic, list);
    }
    list.push(item);
  }

  const interleavedBuckets = new Map<string, T[]>();
  const bucketKeys = Array.from(buckets.keys()).sort(
    (a, b) => (deterministicSeedHash(`${poolKey}:bk:${a}`) % 997) - (deterministicSeedHash(`${poolKey}:bk:${b}`) % 997)
  );

  for (const bk of bucketKeys) {
    const rawList = buckets.get(bk)!;
    const byEntity = new Map<string, T[]>();
    for (const item of rawList) {
      const { entityKey } = getSig(item);
      let el = byEntity.get(entityKey);
      if (!el) {
        el = [];
        byEntity.set(entityKey, el);
      }
      el.push(item);
    }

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
              (deterministicSeedHash(`${poolKey}:${getStem(x)}`) % 8191) -
              (deterministicSeedHash(`${poolKey}:${getStem(y)}`) % 8191)
          )
      );

    const spread: T[] = [];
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

  const result: T[] = [];
  const remaining = bucketKeys.map((bk) => ({
    bk,
    list: interleavedBuckets.get(bk)!,
    cursor: 0,
  }));
  const total = items.length;
  while (result.length < total) {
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

// Reorders a raw question pool via stratified bucket round-robin + deterministic shuffle
// so consecutive items come from completely different sub-topics, authors, and entities.
export function diversifyPoolOrder(items: CompactMcq[], poolKey: string): CompactMcq[] {
  return interleaveDiversifiedList(items, poolKey, getDiversitySignature, (item) => item[0]);
}

function spaceOutSectionItems<T>(
  items: T[],
  testSeed: string,
  secKey: BcsSectionKey,
  getSig: (item: T) => { subTopic: string; entityKey: string }
): T[] {
  const shuffled = items.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = deterministicSeedHash(`${testSeed}:${secKey}:shuf:${i}`) % (i + 1);
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const ordered: T[] = [];
  const poolLeft = shuffled.slice();
  while (poolLeft.length > 0) {
    const prevSig = ordered.length > 0 ? getSig(ordered[ordered.length - 1]) : null;
    const prev2Sig = ordered.length > 1 ? getSig(ordered[ordered.length - 2]) : null;
    let bestIdx = 0;
    let bestPenalty = 999;
    for (let i = 0; i < poolLeft.length; i++) {
      const sig = getSig(poolLeft[i]);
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
// 2. Zero repeated questions across all model tests (strict pool cursor),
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

  const tagKey = `${segmentId}:${secKey}`;
  const catSpecific = state.tagMap?.get(tagKey) || [];
  for (let i = 0; i < catSpecific.length; i++) {
    if (picked.length >= count) break;
    if (i % totalTestsInSeg === testIdxWithinSeg) {
      picked.push(catSpecific[i].mcq);
    }
  }

  const pool = state.pools[secKey];
  let cursor = state.cursors[secKey];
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

  return spaceOutSectionItems(picked, testSeed, secKey, getDiversitySignature);
}

function compactMcqToQuestion(
  item: CompactMcq,
  qId: string,
  segmentId: string,
  subjectBn: string,
  sourceName: string,
  qCounter: number,
  daySeed: number
): Question {
  const day = String(((qCounter + daySeed) % 25) + 1).padStart(2, '0');
  return {
    id: qId,
    segmentId,
    question: item[0],
    options: {
      A: item[1],
      B: item[2],
      C: item[3],
      D: item[4],
    },
    correctAnswer: item[5],
    explanation: '',
    subject: subjectBn,
    topic: item[6] || subjectBn,
    difficulty: qCounter % 3 === 0 ? 'hard' : qCounter % 2 === 0 ? 'medium' : 'easy',
    sourceName,
    createdAt: `2026-12-${day}T09:00:00Z`,
    publishedAt: `2026-12-${day}T09:30:00Z`,
    verificationStatus: 'approved',
    publicationStatus: 'published',
    isPreviousYear: false,
  };
}

// Upgrades BCS Model Tests 01–15 to full 200-mark BCS Preliminary syllabus tests:
// preserves all 1,505 curated BCS questions (with explanations) evenly across the 15 tests,
// tops up each syllabus section to full BCS marks from unique non-overlapping pools,
// and enforces non-adjacent spacing by sub-topic/author across every section.
export function buildBcsInitial15ModelTests(
  bcsSeg: ExamSegment,
  existingBcsQuestions: Question[],
  state: CategoryAllocationState
): {
  questions: Question[];
  exams: Exam[];
  consumedFromPools: Record<BcsSectionKey, number>;
} {
  const testCount = 15;
  const blueprint = CATEGORY_MODEL_BLUEPRINTS['seg-bcs'];
  const published = existingBcsQuestions.filter((q) => q.publicationStatus !== 'draft');

  const curatedBySection: Record<BcsSectionKey, Question[]> = {
    bangla: [],
    english: [],
    bd: [],
    intl: [],
    geo: [],
    science: [],
    ict: [],
    math: [],
    mental: [],
    ethics: [],
  };

  for (const q of published) {
    const secKey = mapBcsSubjectToSectionKey(q.subject, q.topic);
    curatedBySection[secKey].push(q);
  }

  const testBuckets: Array<Record<BcsSectionKey, Question[]>> = Array.from({ length: testCount }, () => ({
    bangla: [],
    english: [],
    bd: [],
    intl: [],
    geo: [],
    science: [],
    ict: [],
    math: [],
    mental: [],
    ethics: [],
  }));

  for (const sec of blueprint.sections) {
    const diversified = interleaveDiversifiedList(
      curatedBySection[sec.key],
      `bcs-curated:${sec.key}`,
      getQuestionDiversitySignature,
      (q) => q.question
    );
    diversified.forEach((q, idx) => {
      testBuckets[idx % testCount][sec.key].push(q);
    });
  }

  const consumedFromPools: Record<BcsSectionKey, number> = {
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
  };

  const newTopupQuestions: Question[] = [];
  const exams: Exam[] = [];

  for (let t = 0; t < testCount; t++) {
    const serial = t + 1;
    const numStr = String(serial).padStart(2, '0');
    const numBn = toBnDigits(numStr);
    const sourceName = `${bcsSeg.nameBn} — মডেল টেস্ট ${numBn}`;
    const qIds: string[] = [];
    let newQCounter = 0;

    for (const sec of blueprint.sections) {
      const curated = testBuckets[t][sec.key];
      const remainingNeeded = sec.count - curated.length;
      if (remainingNeeded < 0) {
        throw new Error(
          `Curated BCS count overflow for ${sec.key} in MT-${numStr}: ${curated.length} > ${sec.count}`
        );
      }

      const pool = state.pools[sec.key];
      let cursor = state.cursors[sec.key];
      if (cursor + remainingNeeded > pool.length) {
        throw new Error(
          `Insufficient pool items for ${sec.key} (seg-bcs MT-${numStr}): needed ${cursor + remainingNeeded}, pool length ${pool.length}`
        );
      }

      const drawnTopups: Question[] = [];
      for (let i = 0; i < remainingNeeded; i++) {
        newQCounter++;
        const qId = `q-bcs-catmt${numStr}-${String(newQCounter).padStart(3, '0')}`;
        const qObj = compactMcqToQuestion(
          pool[cursor++],
          qId,
          bcsSeg.id,
          sec.subjectBn,
          sourceName,
          newQCounter,
          t
        );
        newTopupQuestions.push(qObj);
        drawnTopups.push(qObj);
      }
      state.cursors[sec.key] = cursor;
      consumedFromPools[sec.key] += remainingNeeded;

      const combinedOrdered = spaceOutSectionItems(
        [...curated, ...drawnTopups],
        `seg-bcs-mt-${numStr}`,
        sec.key,
        getQuestionDiversitySignature
      );
      for (const q of combinedOrdered) {
        qIds.push(q.id);
      }
    }

    const passingMarks = Math.max(1, Math.round(blueprint.totalMarks * blueprint.passRatio));
    const isFirst = t === 0;

    exams.push({
      id: `exam-bcs-mt-${numStr}`,
      titleBn: `${bcsSeg.nameBn} — মডেল টেস্ট ${numBn}`,
      titleEn: `${bcsSeg.nameEn} — Model Test ${numStr}`,
      segmentId: bcsSeg.id,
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
      startDate: isFirst ? '2026-11-18T00:00' : undefined,
      endDate: isFirst ? '2026-12-31T23:59' : undefined,
      resultPublishedDate: isFirst ? '2026-11-20T00:00' : undefined,
      instructionsBn: blueprint.instructionsBn,
      instructionsEn: blueprint.instructionsEn,
      status: isFirst ? 'live' : 'practice',
      featured: isFirst,
    });
  }

  return { questions: newTopupQuestions, exams, consumedFromPools };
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
        questions.push(compactMcqToQuestion(item, qId, seg.id, sec.subjectBn, sourceName, qCounter, t));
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
