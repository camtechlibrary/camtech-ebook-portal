/*
 Sorter: keeps Google Drive tidy so it matches the e-book portal.
   CamTech eBook Portal /
     STEM Resources / <category> / book.pdf   -> shown in that category
     CamTech Advisor / <advisor name> / book.pdf -> shown under that advisor
     Magazine / <magazine name> / issue.pdf
 Any PDF or EPUB left loose in the main folder or in "STEM Resources" is moved
 into "STEM Resources / <category>", chosen from its file name with the same rules the portal uses.
 Books in "STEM Resources / General Education" are checked again and moved if a better category now matches.
 Files in the other category, advisor or magazine folders are never touched.
 Run as camtech.library: open this project while signed in as camtech.library@camtech.edu.kh.
 If the log says "Access denied", the script ran as another account (only the owner can move files).
 Fix older mistakes: run previewResort (changes nothing, read the log), then resortBooks. It only moves books that the
 older rules had put in a folder; books that a person moved by hand stay. If the log says "run again", run resortBooks again.
 Setup: run startAutoSort once. To stop: run stopAutoSort.
*/
const SORT_ROOT_ID = '15UQ5uulCe7lyz3xQiyZp_5fqHgD59Fa1';
const SORT_STEM_NAME = 'STEM Resources';
const SORT_MAX_MS = 4 * 60 * 1000;

const SORT_RULES = [
  ['Khmer', /[\u1780-\u17ff]|\b(khmer|cambodia\w*|kampuchea|angkor\w*|phnom penh|siem reap|battambang|tonle sap|mekong|funan|chenla|khmer rouge|pol pot|norodom|sihanouk|jayavarman)\b/],
  // language and study-skill books are General Education, whatever topic they mention
  ['General Education', /\b(ielts|toefl|toeic|english (for|grammar|language|vocabulary)|(english|french|chinese|japanese) (textbook|course ?book)|business english|academic writing|(time|self|stress|anger|pain|weight|classroom|conflict) management)\b/],
  ['Robotic Engineering', /\b(robot\w*|mechatronic\w*|humanoid\w*|manipulators?|ros ?2|robot operating system|drones?|uavs?|quadcopter\w*|self driving|autonomous (vehicles?|systems?|robot\w*|driving|navigation|cars?|mobile)|kinematics|exoskeleton\w*|quadruped\w*|motion planning|slam|servo\w*)\b/],
  ['Cybersecurity', /\b(cyber ?security|cyber\w*|(?<!(food|energy|social|water|job|national|health|homeland|human|global|international|economic|border|environmental|maritime|collective|regional|financial|income) )security|secure (coding|software|systems?|network\w*|programming|communications?|web|code)|cryptograph\w*|cryptology|encryption|privacy|data protection|(?<!(growth|life|brain|bio) )hack(ing|ers?)|penetration test\w*|pentest\w*|malware|ransomware|(digital|computer|network|memory|mobile|cyber|cloud) forensics?|intrusion (detection|prevention)|firewalls?|phishing|vulnerability (assessment|management|research|analysis|scanning)|software vulnerabilit\w*|exploit development|owasp|kali|blockchain|zero trust|threat (intelligence|modeling|hunting))\b/],
  ['Business Intelligence', /\b(business intelligence|business analytics|power bi|tableau|data warehous\w*|olap|dashboards?|decision support|spreadsheets?|excel)\b/],
  ['Data Science & AI Engineering', /\b(artificial intelligence|ai|machine learning|deep learning|neural network\w*|nlp|natural language processing|computer vision|big data|data(?! (structures?|communications?|protection|security|transmission))|datasets?|statistical learning|llms?|large language model\w*|generative (ai|models?|deep|adversarial)|chatgpt|reinforcement learning|pattern recognition|predictive (analytics|model\w*)|tensorflow|pytorch|keras|scikit|pandas|recommender\w*|image (recognition|processing)|speech recognition|bayesian|(linear|logistic) regression|regression (analysis|model\w*)|r programming|forecasting|time series|convex optimi[sz]ation)\b/],
  ['Software Engineering', /\b(software|programming|programmers?|coding|coders?|(clean|source|machine|legacy|low|better|good|beautiful|writing) code|code (complete|reviews?|generation|quality|refactoring)|java|javascript|typescript|python|golang|kotlin|php|ruby on rails|(rust|swift|ruby|react|unity|go) (language|native|js|development|developers?|hooks|projects|cookbook|essentials|in action|game\w*)|(learning|learn|mastering|effective|beginning|programming|introduction to|pro|head first) (rust|swift|ruby|react|unity|go)|html5?|css3?|react ?js|angular|vue ?js|node ?js|django|flask|spring boot|web (development|design|applications?|apps?|programming|scraping|services|technolog\w*|servers?|apis?)|front ?end|back ?end|full ?stack|mobile (apps?|applications?|development)|app development|android|ios|devops|docker|kubernetes|git|github|agile|scrum|algorithms?|data structures?|databases?|sql|mysql|postgres\w*|mongodb|nosql|operating systems?|linux|unix|computer science|computing|cloud (native|computing|architecture|services|infrastructure)|aws|azure|microservices?|design patterns?|object oriented|compilers?|unit testing|apis?|game development|refactoring|networking|data communications?|computers?|websites?|internet (technolog\w*|protocols?|programming)|information technology|information systems?|microsoft (office|word)|digital literacy)\b|(^| )c(\+\+|#)( |$)/],
  ['Architecture', /\b(architectur\w*|architects?|urban (planning|design|development)|landscape (architecture|design)|interior design|buildings|building (design|construction|information|materials|science|services|codes?|technology)|construction (management|materials|technology|projects?|methods|industry|engineering)|(building|residential|steel|concrete) construction|housing|revit|sketchup|autocad|green building|sustainable design)\b/],
  ['Engineering', /\b(engineering|engineers?|electrical|electronics?|circuits?|mechanical|structural (analysis|design|steel|dynamics|mechanics)|control systems?|control theory|signal processing|signals and systems|electric (machines?|power|circuits?|motors?|vehicles?)|electricity|telecommunication\w*|5g|wireless|antennas?|embedded|microcontrollers?|arduino|raspberry pi|iot|internet of things|sensors?|power systems?|power electronics|(renewable|solar|wind|nuclear|electrical) energy|energy (systems?|storage|efficiency|conversion)|solar (power|cells?|panels?)|thermodynamics?|fluid (mechanics|dynamics)|materials science|(composite|strength of) materials|manufacturing|automation|plc|vlsi|semiconductors?|matlab|simulink|linear algebra|discrete math\w*|applied math\w*|numerical (methods|analysis)|calculus|differential equations?|probability|statistics|technical writing|problem solving|physics|(engineering|classical|applied|solid|soil|fracture|continuum) mechanics|optics|electromagneti\w*|technical drawing|cad)\b/],   // shared skills for every tech major
  ['Business Intelligence', /\b(business\w*|(?<!(waste|water|disease|forest|emotion) )management|managers?|marketing|finance|financial|accounting|economics?|economy|entrepreneur\w*|start ?ups?|leadership|(?<!(learning|teaching|reading|writing|study|military) )strateg(y|ies|ic)|supply chain|logistics|invest(ing|ments?|ors?)|banking|sales|negotiat\w*|human resources?|e ?commerce|analytics|trading|stock market)\b/],
];
const SORT_FALLBACK = 'General Education';

function sortCategory_(fileName, rules) {
  const t = String(fileName || '').toLowerCase().replace(/\.(pdf|epub)$/i, '')
    .replace(/[_.\-–—()[\]{},;:!?'"/\\]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [cat, re] of (rules || SORT_RULES)) if (re.test(t)) return cat;
  return SORT_FALLBACK;
}

function sortSubfolder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function sortLooseBooks() {
  const start = Date.now();
  const root = DriveApp.getFolderById(SORT_ROOT_ID);
  const stem = sortSubfolder_(root, SORT_STEM_NAME);
  const cache = {};
  let moved = 0, skipped = 0;
  const general = sortSubfolder_(stem, SORT_FALLBACK);   // re-check General Education: newer rules may now find a better category
  for (const from of [root, stem, general]) {
    const files = from.getFiles();
    while (files.hasNext()) {
      if (Date.now() - start > SORT_MAX_MS) { Logger.log('Time limit: the rest is sorted next run.'); break; }
      const f = files.next();
      const name = f.getName(), type = f.getMimeType();
      if (!(type === 'application/pdf' || type === 'application/epub+zip' || /\.(pdf|epub)$/i.test(name))) { skipped++; continue; }
      const cat = sortCategory_(name);
      if (from === general && cat === SORT_FALLBACK) continue;   // still General Education: leave it
      const dest = cache[cat] || (cache[cat] = sortSubfolder_(stem, cat));
      try { f.moveTo(dest); moved++; Logger.log('Moved: ' + name + '  ->  ' + cat); }
      catch (e) { Logger.log('Could not move ' + name + ': ' + e.message); }
    }
  }
  Logger.log('Done. Moved ' + moved + ' book(s); left ' + skipped + ' non-book file(s) where they are.');
}

function startAutoSort() {
  stopAutoSort();
  ScriptApp.newTrigger('sortLooseBooks').timeBased().everyMinutes(15).create();
  Logger.log('Auto-sort is on: every 15 minutes.');
}
function stopAutoSort() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'sortLooseBooks').forEach((t) => ScriptApp.deleteTrigger(t));
}

/* ---------- One-time fix: books that the older sorting rules put in the wrong category ---------- */
function previewResort() { resort_(false); }
function resortBooks() { resort_(true); }
function resort_(apply) {
  const start = Date.now();
  const stem = sortSubfolder_(DriveApp.getFolderById(SORT_ROOT_ID), SORT_STEM_NAME);
  const cache = {};
  let n = 0, seen = 0, failed = 0;
  const folders = stem.getFolders();
  while (folders.hasNext()) {
    const from = folders.next(), here = from.getName().trim();
    const files = from.getFiles();
    while (files.hasNext()) {
      if (Date.now() - start > SORT_MAX_MS) { Logger.log('Time limit after ' + seen + ' books: ' + n + (apply ? ' moved. Please run again.' : ' would move so far.')); return; }
      const f = files.next(), name = f.getName(); seen++;
      const cat = sortCategory_(name);
      if (cat === here) continue;
      if (sortCategory_(name, SORT_OLD_A) !== here && sortCategory_(name, SORT_OLD_B) !== here) continue;   // a person chose this folder: leave it
      n++;
      if (!apply) { if (n <= 300) Logger.log(name + ':  ' + here + '  ->  ' + cat); continue; }
      try { f.moveTo(cache[cat] || (cache[cat] = sortSubfolder_(stem, cat))); Logger.log('Moved: ' + name + ':  ' + here + '  ->  ' + cat); }
      catch (e) { n--; failed++; Logger.log('Could not move ' + name + ': ' + e.message); }
    }
  }
  Logger.log((apply ? 'Done. Moved ' : 'Preview only, nothing changed. Would move ') + n + ' of ' + seen + ' books.' + (failed ? ' Could not move ' + failed + '.' : ''));
}

// The rules used before 24 December 2026 (only to recognise books that were sorted automatically)
const SORT_OLD_A = [
  ['Khmer', /[\u1780-\u17ff]|\b(khmer|cambodia\w*|kampuchea|angkor\w*|phnom penh|siem reap|battambang|tonle sap|mekong|funan|chenla|khmer rouge|pol pot|norodom|sihanouk|jayavarman)\b/],
  ['Robotic Engineering', /\b(robot\w*|mechatronic\w*|humanoid\w*|manipulator\w*|ros2?|drones?|uavs?|quadcopter\w*|self driving|autonomous (vehicle|vehicles|system|systems|robot\w*|driving|navigation|car|cars)|kinematic\w*|exoskeleton\w*|legged|quadruped\w*|motion planning|slam|servo\w*)\b/],
  ['Cybersecurity', /\b(cyber\w*|(?<!(food|energy|social|water|job|national|health) )security|secure|cryptograph\w*|cryptology|encryption|hack\w*|penetration test\w*|pentest\w*|malware|ransomware|forensic\w*|intrusion|firewall\w*|phishing|vulnerabilit\w*|exploit\w*|owasp|kali|blockchain|zero trust|threat (intelligence|modeling|hunting))\b/],
  ['Business Intelligence', /\b(business intelligence|business analytics|power bi|tableau|data warehous\w*|olap|dashboard\w*|decision support|spreadsheet\w*|excel)\b/],
  ['Data Science & AI Engineering', /\b(artificial intelligence|ai|machine learning|deep learning|neural network\w*|nlp|natural language|computer vision|data scien\w*|data mining|data engineering|big data|data analy\w*|statistic\w*|probability|llms?|large language model\w*|generative|chatgpt|reinforcement learning|pattern recognition|predictive|tensorflow|pytorch|keras|scikit|pandas|recommender\w*|image recognition|speech recognition|bayesian|regression)\b/],
  ['Software Engineering', /\b(software|programming|programmer\w*|coding|code|java|javascript|typescript|python|golang|rust|kotlin|swift|php|ruby|html5?|css3?|react|angular|vue|node ?js|django|flask|spring boot|web (development|design|applications?|apps?|programming)|front ?end|back ?end|full ?stack|mobile (app\w*|development)|android|ios|devops|docker|kubernetes|git|github|agile|scrum|algorithm\w*|data structures?|databases?|sql|mysql|postgres\w*|mongodb|nosql|operating systems?|linux|unix|computer science|computing|cloud|microservice\w*|design patterns?|object oriented|compilers?|unit testing|software testing|apis?|game development|unity|clean code|refactoring|computer networks?|networking|computer architecture|computer organi[sz]ation|computer systems?)\b|(^| )c(\+\+|#)( |$)/],
  ['Business Intelligence', /\b(business\w*|management|managers?|marketing|finance|financial|accounting|economics?|economy|entrepreneur\w*|start ?ups?|leadership|strateg\w*|project management|supply chain|logistic\w*|invest\w*|banking|sales|negotiat\w*|human resources?|e ?commerce|analytics|trading|stock market)\b/],
  ['Architecture', /\b(architectur\w*|urban (planning|design)|landscape|interior design|building design|buildings?|construction|housing|revit|sketchup|autocad|green building|sustainable design)\b/],
  ['Engineering', /\b(engineering|engineers?|electrical|electronic\w*|circuits?|mechanical|civil|structural|control systems?|control theory|signal processing|signals?|electric\w*|telecommunication\w*|5g|wireless|antenna\w*|embedded|microcontroller\w*|arduino|raspberry pi|iot|internet of things|sensors?|power systems?|renewable|energy|solar|thermodynamic\w*|fluid\w*|materials|manufacturing|automation|plc|vlsi|semiconductor\w*|matlab|simulink|for engineers|engineering mathematics|linear algebra|discrete math\w*|numerical (methods|analysis)|calculus|differential equations?|probability|statistics|statistical|technical writing|problem solving|engineering design|physics for)\b/],   // shared skills for every tech major; everything else goes to General Education
];
const SORT_OLD_B = [
  ['Khmer', /[\u1780-\u17ff]|\b(khmer|cambodia\w*|kampuchea|angkor\w*|phnom penh|siem reap|battambang|tonle sap|mekong|funan|chenla|khmer rouge|pol pot|norodom|sihanouk|jayavarman)\b/],
  ['Robotic Engineering', /\b(robot\w*|mechatronic\w*|humanoid\w*|manipulator\w*|ros2?|drones?|uavs?|quadcopter\w*|self driving|autonomous (vehicle|vehicles|system|systems|robot\w*|driving|navigation|car|cars)|kinematic\w*|exoskeleton\w*|legged|quadruped\w*|motion planning|slam|servo\w*)\b/],
  ['Cybersecurity', /\b(cyber\w*|(?<!(food|energy|social|water|job|national|health) )security|secure|cryptograph\w*|cryptology|encryption|privacy|data protection|hack\w*|penetration test\w*|pentest\w*|malware|ransomware|forensic\w*|intrusion|firewall\w*|phishing|vulnerabilit\w*|exploit\w*|owasp|kali|blockchain|zero trust|threat (intelligence|modeling|hunting))\b/],
  ['Business Intelligence', /\b(business intelligence|business analytics|power bi|tableau|data warehous\w*|olap|dashboard\w*|decision support|spreadsheet\w*|excel)\b/],
  ['Data Science & AI Engineering', /\b(artificial intelligence|ai|machine learning|deep learning|neural network\w*|nlp|natural language|computer vision|data scien\w*|data mining|data engineering|big data|data analy\w*|statistic\w*|probability|llms?|large language model\w*|generative|chatgpt|reinforcement learning|pattern recognition|predictive|tensorflow|pytorch|keras|scikit|pandas|recommender\w*|image recognition|speech recognition|bayesian|regression|data|datasets?|visuali[sz]ation|r programming|forecasting|time series|optimi[sz]ation)\b/],
  ['Software Engineering', /\b(software|programming|programmer\w*|coding|code|java|javascript|typescript|python|golang|rust|kotlin|swift|php|ruby|html5?|css3?|react|angular|vue|node ?js|django|flask|spring boot|web (development|design|applications?|apps?|programming)|front ?end|back ?end|full ?stack|mobile (app\w*|development)|android|ios|devops|docker|kubernetes|git|github|agile|scrum|algorithm\w*|data structures?|databases?|sql|mysql|postgres\w*|mongodb|nosql|operating systems?|linux|unix|computer science|computing|cloud|microservice\w*|design patterns?|object oriented|compilers?|unit testing|software testing|apis?|game development|unity|clean code|refactoring|computer networks?|networking|computer architecture|computer organi[sz]ation|computer systems?|computers?|internet|websites?|web|apps?|information technology|information systems?|microsoft office|word processing|digital literacy|it fundamentals)\b|(^| )c(\+\+|#)( |$)/],
  ['Business Intelligence', /\b(business\w*|management|managers?|marketing|finance|financial|accounting|economics?|economy|entrepreneur\w*|start ?ups?|leadership|strateg\w*|project management|supply chain|logistic\w*|invest\w*|banking|sales|negotiat\w*|human resources?|e ?commerce|analytics|trading|stock market)\b/],
  ['Architecture', /\b(architectur\w*|urban (planning|design)|landscape|interior design|building design|buildings?|construction|housing|revit|sketchup|autocad|green building|sustainable design)\b/],
  ['Engineering', /\b(engineering|engineers?|electrical|electronic\w*|circuits?|mechanical|civil|structural|control systems?|control theory|signal processing|signals?|electric\w*|telecommunication\w*|5g|wireless|antenna\w*|embedded|microcontroller\w*|arduino|raspberry pi|iot|internet of things|sensors?|power systems?|renewable|energy|solar|thermodynamic\w*|fluid\w*|materials|manufacturing|automation|plc|vlsi|semiconductor\w*|matlab|simulink|for engineers|engineering mathematics|linear algebra|discrete math\w*|numerical (methods|analysis)|calculus|differential equations?|probability|statistics|statistical|technical writing|problem solving|engineering design|physics|mechanics|optics|electromagneti\w*|technical drawing|cad)\b/],   // shared skills for every tech major; everything else goes to General Education
];
