// SAT müfredatı (Digital SAT, College Board içerik alanları ve becerileri). Ders anahtarı = deneme bölümü anahtarı.
// Konu adları resmî İngilizce adlarıyla bırakıldı: öğrenciler kaynaklarda ve sınavda bu adlarla karşılaşır.
const g = (group, ...topics) => ({ group, topics: topics.map(([label, value]) => ({ label, value })) });

export const SAT_TOPIC_GROUPS = {
  reading: [
    g('Craft and Structure', ['Words in Context', 'words-in-context'], ['Text Structure and Purpose', 'text-structure'], ['Cross-Text Connections', 'cross-text']),
    g('Information and Ideas', ['Central Ideas and Details', 'central-ideas'], ['Command of Evidence: Textual', 'evidence-textual'], ['Command of Evidence: Quantitative', 'evidence-quant'], ['Inferences', 'inferences']),
    g('Standard English Conventions', ['Boundaries (punctuation)', 'boundaries'], ['Form, Structure, and Sense', 'form-structure-sense']),
    g('Expression of Ideas', ['Rhetorical Synthesis', 'rhetorical-synthesis'], ['Transitions', 'transitions']),
  ],
  math: [
    g('Algebra', ['Linear equations in one variable', 'linear-eq-one'], ['Linear equations in two variables', 'linear-eq-two'], ['Linear functions', 'linear-functions'], ['Systems of two linear equations', 'linear-systems'], ['Linear inequalities', 'linear-ineq']),
    g('Advanced Math', ['Equivalent expressions', 'equivalent-expr'], ['Nonlinear equations and systems', 'nonlinear-eq'], ['Nonlinear functions', 'nonlinear-functions']),
    g('Problem-Solving and Data Analysis', ['Ratios, rates, and units', 'ratios-rates'], ['Percentages', 'percentages'], ['One-variable data: center and spread', 'one-var-data'], ['Two-variable data: models and scatterplots', 'two-var-data'],
      ['Probability and conditional probability', 'probability'], ['Inference from sample statistics', 'inference-sample'], ['Evaluating statistical claims', 'stat-claims']),
    g('Geometry and Trigonometry', ['Area and volume', 'area-volume'], ['Lines, angles, and triangles', 'lines-angles'], ['Right triangles and trigonometry', 'right-triangles'], ['Circles', 'circles']),
  ],
};
