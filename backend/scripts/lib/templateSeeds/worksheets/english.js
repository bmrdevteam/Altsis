/** 영어로 쓴 활동지. 미국 학교의 학년 구분을 따른다 */
import { blank, gap, p, pages, pic, run, sheet, wide } from "./parts.js";

const story = () => {
  const s = sheet("elementary", "berry", "en");
  return pages(
    s.head({ unit: "Grades 2–3 Reading · Story Elements", title: "The Fox Who Lost a Mitten", sub: "Who, where, what happened, and how it ended.", art: "story-head", size: 28 }),
    s.talk("fox", "Before you read", "Think of a time you lost something. How did you feel? What did you do?"),
    s.boxes([p(run("Fox had one red mitten left. The other was gone! He looked under the snowy log. He looked behind the mill. “Has anyone seen my mitten?” he called. Mouse poked her head out. She was wearing it like a sleeping bag. “I was so cold,” she whispered. Fox smiled. “Keep it,” he said. “I have a pocket for this paw.”", { s: 15, c: s.L.ink, f: 1 }), "left", 1.75)]),
    gap,
    s.step("1", "Fill in the story map."),
    s.table(["Characters", "Setting", "Problem", "How it ends"], [[3, 3, 3, 3]]),
    gap,
    s.step("2", "How did Fox’s feelings change?", "Write one word for each, and show the words that told you."),
    s.boxes(["At first", "When he found the mitten", "At the end"].map((time) => p(run(time, { s: 14, c: s.L.main, b: 1 })) + blank(2))),
    gap,
    s.step("3", "Draw what happens the next day. Then write about it."),
    s.dashes(blank(4), blank(4)),
    gap,
    s.check("Check", "I know who and where", "I found the problem", "I can tell the ending")
  );
};

const arrays = () => {
  const s = sheet("elementary", "tomato", "en");
  const sentence = p(run("____ rows of ____ = ____", { s: 15 }), "center") + p(run("____ × ____ = ____", { s: 15, b: 1 }), "center");
  return pages(
    s.head({ unit: "Grade 3 Math · Multiplication", title: "Rows and Rows of Fruit", sub: "Use arrays to see what multiplication means.", art: "array-head" }),
    s.talk("chef", "Think first", "The baker puts 5 apples in each row. She makes 3 rows. How can you find the total without counting one by one?"),
    gap,
    s.step("1", "Write the rows, then write the multiplication sentence."),
    s.boxes(["arr1", "arr2", "arr3"].map((art) => pic(art, 128) + sentence)),
    gap,
    s.step("2", "Draw an array for each one.", "Circle the dots you need."),
    s.boxes(["4 × 6 = ____", "5 × 7 = ____", "3 × 9 = ____"].map((text) => p(run(text, { s: 16, c: s.L.main, b: 1 }), "center") + pic("dots", 128))),
    gap,
    s.step("3", "Turn it around."),
    s.boxes([p(run("Does 3 × 5 have the same total as 5 × 3? Draw or write how you know.", { s: 15, c: s.L.ink })) + blank(1)]),
    gap,
    s.step("4", "Write your own story problem for 4 × 8."),
    s.lines(2),
    gap,
    s.check("Check", "I can draw an array", "I can write the sentence", "I can explain it")
  );
};

const water = () => {
  const s = sheet("elementary", "sky", "en");
  return pages(
    s.head({ unit: "Grades 4–5 Science · Earth’s Water", title: "Where Does the Rain Go?", sub: "Follow a drop of water on its journey.", art: "water-head", size: 30 }),
    s.talk("drop", "Think first", "After a storm the playground is covered in puddles. By the next afternoon they are gone. Where did the water go?"),
    gap,
    s.step("1", "Label the water cycle.", "Use the word bank."),
    s.boxes([{ h: pic("water-cycle", 380), pad: 5, span: 4 }], ["1", "2", "3", "4"].map((n) => p(s.strong(n) + " _______________"))),
    s.tag("Word bank", p(run(["collection", "condensation", "evaporation", "precipitation"].join(wide(4)), { s: 15, c: s.L.ink, b: 1 }), "center")),
    gap,
    s.step("2", "Finish the sentences."),
    s.boxes([p(run("Heat from the ____________ turns water into vapor.", { s: 15 })) + p(run("The vapor cools and forms ____________.", { s: 15 })) + p(run("When the drops get heavy, they fall as ____________.", { s: 15 }))]),
    gap,
    s.step("3", "Your turn", "Draw or write what happens to a puddle on a hot day."),
    s.dashes(...["First", "Next", "Last"].map((time) => p(run(time, { s: 14, c: s.L.main, b: 1 })) + blank(2))),
    gap,
    s.check("Check", "I can name the steps", "I can put them in order", "I can explain why")
  );
};

const show = () => {
  const s = sheet("middle", "berry", "en");
  return pages(
    s.head({ unit: "Grades 6–8 Writing · Narrative", title: "Show, Don’t Tell", sub: "Let readers see the feeling for themselves.", art: "show-head" }),
    s.boxes(
      [p(run("Telling", { s: 14, c: s.L.main, b: 1 })) + p(run("Maya was nervous about the audition.", { s: 15, c: s.L.ink, f: 1 })), p(run("Showing", { s: 14, c: s.L.main, b: 1 })) + p(run("Maya folded the sheet music until it was the size of a stamp. She unfolded it, smoothed it flat, and folded it again.", { s: 15, c: s.L.ink, f: 1 }), "left", 1.7)]
    ),
    gap,
    s.step("1", "What did you see?", "Look at the second version."),
    s.table(["What Maya does", "What it tells you", "Words that work hard"], [["", "", ""], ["", "", ""]]),
    gap,
    s.step("2", "Rewrite each sentence so it shows."),
    s.table(["Telling", "Showing"], [["Leo was angry at his sister.", ""], ["The house was very old.", ""], ["It was the best day of summer.", ""]], [220, 0]),
    gap,
    s.step("3", "Now your own scene.", "Pick a feeling. Never name it."),
    s.boxes([p(s.strong("My feeling (secret): ") + run("______________", { s: 15 })), p(s.strong("Body, sound, place: ") + run("______________", { s: 15 }))]),
    s.lines(3),
    gap,
    s.tag("Partner", p(run("I think the feeling is ______________ because ____________________________.", { s: 15, c: s.L.ink })))
  );
};

const ratios = () => {
  const s = sheet("middle", "clay", "en");
  return pages(
    s.head({ unit: "Grades 6–7 Math · Ratios", title: "Ratios at the Café", sub: "Keep the taste the same, whatever the size.", art: "cafe-head" }),
    s.tag("Key idea", p(run("A ratio compares two amounts. ", { s: 15, c: s.L.ink }) + "$2:3$" + run(" and ", { s: 15, c: s.L.ink }) + "$4:6$" + run(" are equivalent because both parts were multiplied by 2.", { s: 15, c: s.L.ink }))),
    gap,
    s.step("1", "Hot chocolate uses 2 scoops of cocoa for every 3 cups of milk.", "Fill in the table."),
    s.boxes(...[["Scoops of cocoa", "2", "4", "", "10"], ["Cups of milk", "3", "", "12", ""]].map(([name, ...amounts]) => [{ h: p(s.strong(name)), w: 160 }, ...amounts.map((amount) => p(run(amount, { s: 16 }), "center"))])),
    gap,
    s.step("2", "Which one tastes stronger?", "Show how you compared them."),
    s.boxes([p(s.strong("Mix A") + run(`${wide(2)}3 scoops to 5 cups`, { s: 15 })) + blank(3), p(s.strong("Mix B") + run(`${wide(2)}5 scoops to 8 cups`, { s: 15 })) + blank(3)]),
    gap,
    s.step("3", "Solve."),
    s.boxes([p(run("The café makes 24 cups of milk into hot chocolate for a party. How many scoops of cocoa does it need?", { s: 15, c: s.L.ink })) + blank(3), p(run("A box holds 50 scoops. How many cups of milk can one box flavor?", { s: 15, c: s.L.ink })) + blank(3)]),
    gap,
    s.step("4", "Write a ratio from your own kitchen and double it."),
    s.lines(2),
    gap,
    s.check("Check", "I can build a table", "I can compare ratios", "I can solve with them")
  );
};

const web = () => {
  const s = sheet("middle", "pine", "en");
  return pages(
    s.head({ unit: "Grades 6–8 Science · Ecosystems", title: "Who Eats Whom?", sub: "Trace energy through a meadow food web.", art: "web-head" }),
    s.tag("Key idea", p(run("An arrow points from the food to the eater. It shows where the energy goes.", { s: 15, c: s.L.ink }))),
    gap,
    s.step("1", "Read the web."),
    s.boxes([{ h: pic("foodweb", 380), pad: 5 }]),
    s.table(["Producers", "Primary consumers", "Predators"], [[1, 1, 1]]),
    gap,
    s.step("2", "Write two food chains that end with the hawk."),
    s.boxes([p(run("1.  ____________ → ____________ → ____________", { s: 15 })) + p(run("2.  ____________ → ____________ → ____________ → ____________", { s: 15 }))]),
    gap,
    s.step("3", "A disease kills most of the mice.", "Predict, and give a reason from the web."),
    s.table(["Population", "Up, down, or same?", "Why"], [["Grasshoppers", "", ""], ["Snakes", "", ""], ["Berry bushes", "", ""]], [140, 190, 0]),
    gap,
    s.step("4", "Why are there always fewer hawks than rabbits? Use the word energy."),
    s.lines(1)
  );
};

const essay = () => {
  const s = sheet("high", "deep", "en");
  return pages(
    s.head({ unit: "Grades 9–10 English · Argument", title: "Should School Start Later?", sub: "Find the claim, weigh the evidence, and answer back.", art: "essay-head" }),
    s.reading(
      [
        ["1", "Every weekday at 7:20, half of our homeroom is awake and the other half is pretending. Our school should begin the day at 8:30."],
        ["2", "Teenagers are not lazy; they are on a later clock. When we surveyed 120 students here, 84 said they slept less than seven hours on school nights."],
        ["3", "Some families worry about rides and after-school jobs. Those are real problems. But a bus schedule can be changed. A tired brain cannot be argued awake."],
      ],
      "Words to know",
      ["<strong>claim</strong> what the writer wants you to believe", "<strong>evidence</strong> facts that support it", "<strong>counterclaim</strong> what the other side says", "A made-up student editorial. The survey is made up too."]
    ),
    gap,
    s.step("1", "Take the argument apart."),
    s.table(["Claim", "Evidence", "Counterclaim and reply"], [[2, 2, 2]]),
    gap,
    s.step("2", "How strong is it?", "Circle a number, then explain."),
    s.table(["", "1 weak – 5 strong", "Why"], [["The evidence fits the claim.", `1${wide(3)}2${wide(3)}3${wide(3)}4${wide(3)}5`, ""], ["The writer is fair to the other side.", `1${wide(3)}2${wide(3)}3${wide(3)}4${wide(3)}5`, ""]], [200, 150, 0]),
    gap,
    s.step("3", "Write back in two sentences.", "Agree, disagree, or add a condition."),
    s.lines(2),
    gap,
    s.check("Check", "I found the claim", "I judged the evidence", "I gave my reason")
  );
};

const slope = () => {
  const s = sheet("high", "night", "en");
  const ask = (text) => p(run(text, { s: 14, c: s.L.ink }));
  return pages(
    s.head({ unit: "Algebra 1 · Linear Functions", title: "Every Slope Tells a Story", sub: "Read a graph, write the equation, and say what it means.", art: "slope-head" }),
    s.tag("Key idea", p(run("In ", { s: 15 }) + "$y=mx+b$" + run(", ", { s: 15 }) + "$m$" + run(" is the slope (how fast it changes) and ", { s: 15 }) + "$b$" + run(" is the y-intercept (where it starts).", { s: 15 }))),
    gap,
    s.step("1", "Ana is saving for a guitar.", "Use the graph."),
    s.boxes([{ h: pic("savings", 232), pad: 5, w: 286 }, { h: ask("How much did she start with?") + p("$b=$ ________") + ask("How much does she save each week?") + p("$m=$ ________") + ask("Write the equation.") + p("$y=$ ________________") + ask("When will she have $95?".replace("$", "&#36;")) + p("________________"), v: "top" }]),
    gap,
    s.step("2", "Match the story to the slope."),
    s.table(["Story", "Slope: +, − or 0", "How you know"], [["A candle burns down.", "", ""], ["A car stays parked.", "", ""], ["Water fills a bathtub.", "", ""]], [210, 190, 0]),
    gap,
    s.step("3", "Graph it.", "A phone starts at 90% and loses 15% every hour."),
    s.boxes([{ h: p(run("Equation", { s: 14, c: s.L.main, b: 1 })) + blank(1) + p(run("When does it reach 0%?", { s: 14, c: s.L.main, b: 1 })) + blank(1) + p(run("Label your axes.", { s: 13, c: s.L.dim })), v: "top" }, { h: pic("grid", 200), pad: 5, w: 286 }]),
    gap,
    s.check("Check", "I can read m and b", "I can write the equation", "I can tell the story")
  );
};

const chemistry = () => {
  const s = sheet("high", "plum", "en");
  const equation = (text) => ({ h: p(text, "left", 2.2) });
  return pages(
    s.head({ unit: "Chemistry · Reactions", title: "Nothing Gets Lost", sub: "Balance equations by counting atoms.", art: "chem-head" }),
    s.tag("Key idea", p(run("Atoms are not created or destroyed in a chemical reaction. Change the <strong>coefficients</strong>, never the small subscripts.", { s: 15, c: s.L.ink }))),
    gap,
    s.step("1", "Find the problem, then fix it."),
    s.boxes([{ h: pic("h2o", 480), pad: 5, span: 2 }], [p(run("Count first", { s: 14, c: s.L.main, b: 1 })) + p(run("H: ____ in, ____ out", { s: 15 })) + p(run("O: ____ in, ____ out", { s: 15 })), p(run("Balanced", { s: 14, c: s.L.main, b: 1 })) + p("$\\square\\,\\mathrm{H_2}+\\square\\,\\mathrm{O_2}\\rightarrow\\square\\,\\mathrm{H_2O}$", "left", 2.2)]),
    gap,
    s.step("2", "Balance each equation.", "Write 1 if the coefficient is one."),
    s.boxes(
      [equation("$\\square\\,\\mathrm{N_2}+\\square\\,\\mathrm{H_2}\\rightarrow\\square\\,\\mathrm{NH_3}$"), equation("$\\square\\,\\mathrm{Mg}+\\square\\,\\mathrm{O_2}\\rightarrow\\square\\,\\mathrm{MgO}$")],
      [equation("$\\square\\,\\mathrm{CH_4}+\\square\\,\\mathrm{O_2}\\rightarrow\\square\\,\\mathrm{CO_2}+\\square\\,\\mathrm{H_2O}$"), equation("$\\square\\,\\mathrm{Fe}+\\square\\,\\mathrm{O_2}\\rightarrow\\square\\,\\mathrm{Fe_2O_3}$")]
    ),
    gap,
    s.step("3", "Draw the particles for the first equation in part 2."),
    s.dashes(p(run("Before", { s: 14, c: s.L.main, b: 1 })) + blank(2), p(run("After", { s: 14, c: s.L.main, b: 1 })) + blank(2)),
    gap,
    s.step("4", "A classmate balances water by writing H₂O₂. What is wrong with that?"),
    s.lines(2),
    gap,
    s.check("Check", "I can count atoms", "I can balance", "I can explain why")
  );
};

export const ENGLISH = [
  { file: "en-story-map", title: "The Fox Who Lost a Mitten (Grades 2–3 Reading)", description: "Read a short story and map who, where and what happened.", make: story },
  { file: "en-arrays", title: "Rows and Rows of Fruit (Grade 3 Math)", description: "See multiplication as rows and columns.", make: arrays },
  { file: "en-water-cycle", title: "Where Does the Rain Go? (Grades 4–5 Science)", description: "Label the water cycle and explain a puddle.", make: water },
  { file: "en-show-dont-tell", title: "Show, Don’t Tell (Grades 6–8 Writing)", description: "Turn telling sentences into scenes.", make: show },
  { file: "en-ratios", title: "Ratios at the Café (Grades 6–7 Math)", description: "Build ratio tables and compare mixtures.", make: ratios },
  { file: "en-food-web", title: "Who Eats Whom? (Grades 6–8 Science)", description: "Trace energy through a food web and predict changes.", make: web },
  { file: "en-argument", title: "Should School Start Later? (Grades 9–10 English)", description: "Find the claim, weigh the evidence and write back.", make: essay },
  { file: "en-slope", title: "Every Slope Tells a Story (Algebra 1)", description: "Read, write and graph linear functions.", make: slope },
  { file: "en-balancing", title: "Nothing Gets Lost (Chemistry)", description: "Balance chemical equations by counting atoms.", make: chemistry },
];
