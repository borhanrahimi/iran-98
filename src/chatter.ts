/** What people say to each other in the street, as Persian and English. The two speakers take turns, line by line. */
export const CONVERSATIONS: Record<string, [persian: string, english: string][]> = {
  garden: [
    ["دیروز رفتم دروازه قرآن، باد خنکی میومد.", "I went up to the Quran Gate yesterday. There was a lovely breeze."],
    ["کاشکی به منم می‌گفتی، با هم می‌رفتیم.", "You should have told me. We could have gone together."],
    ["جمعه می‌ریم باغ ارم، خوبه؟", "Let's go to Eram Garden on Friday. All right?"],
    ["عالیه! من چایی میارم.", "Great! I'll bring the tea."],
  ],
  bench: [
    ["مامان‌بزرگ، پس کی بستنی می‌خوریم؟", "Grandma, when are we having ice cream?"],
    ["یه کم صبر کن عزیزم، تازه نشستیم.", "Be patient, my dear. We've only just sat down."],
    ["دو تا می‌خوام!", "I want two!"],
    ["اول یکی بخور، بعد ببینیم.", "Have one first, then we'll see."],
  ],
  fruit: [
    ["آقا، این انارها کیلویی چنده؟", "How much are these pomegranates per kilo?"],
    ["قابل شما رو نداره، شیرینِ شیرینه.", "Be my guest! They're as sweet as can be."],
    ["دو کیلو بدید، خوباش رو بذارید.", "Two kilos, please. Give me the good ones."],
    ["چشم خانم، همه‌ش دست‌چینه.", "Of course, ma'am. They're all hand-picked."],
  ],
  faloodeh: [
    ["بفرما، فالوده‌ی شیرازی با آبلیمو!", "Here you go, Shirazi faloodeh with lime!"],
    ["دستت درد نکنه، یه بستنی هم بده.", "Thank you! One ice cream too, please."],
    ["به روی چشم. زعفرونی باشه؟", "With pleasure. Saffron?"],
    ["آره، پسته‌ش رو هم زیاد کن.", "Yes, and plenty of pistachio."],
  ],
  lunch: [
    ["امروز سر کار پدرم دراومد.", "Work wore me out today."],
    ["ولش کن، بیا ساندویچت رو بخور.", "Forget about it. Eat your sandwich."],
    ["بعدش یه چایی بزنیم؟", "Tea afterwards?"],
    ["چرا که نه، عجله‌ای نداریم.", "Why not? We're in no hurry."],
  ],
  football: [
    ["دیشب بازی رو دیدی؟", "Did you see the match last night?"],
    ["آره بابا، تا دقیقه‌ی نود جونم به لبم رسید!", "Of course. I was on edge until the ninetieth minute!"],
    ["دروازه‌بانشون معرکه بود.", "Their goalkeeper was amazing."],
    ["این هفته بیاین خونه‌ی ما، با هم ببینیم.", "Come to our place this week. We'll watch it together."],
  ],
  grocer: [
    ["مادر جان، ماست تازه هم رسیده.", "We've got fresh yoghurt in too, dear."],
    ["یه سطل بده پسرم، با یه بسته سبزی.", "A tub of it, son, and a bunch of herbs."],
    ["چیز دیگه‌ای لازم ندارید؟", "Will there be anything else?"],
    ["نه، خدا برکت بده.", "No, that's all. Bless you."],
  ],
  neighbours: [
    ["عروسی دخترت کیه؟ مبارک باشه!", "When's your daughter's wedding? Congratulations!"],
    ["ممنون! دو هفته‌ی دیگه، حتماً بیاید.", "Thank you! In two weeks. You must come."],
    ["لباسش رو از بازار وکیل گرفتید؟", "Did you get her dress at Vakil Bazaar?"],
    ["آره، پارچه‌ش رو خودم انتخاب کردم.", "Yes, I chose the fabric myself."],
  ],
  kebab: [
    ["این کبابی بهترینِ شهره.", "This kebab place is the best in town."],
    ["نونش رو نگاه، داغِ داغه.", "Look at that bread, it's piping hot."],
    ["بعدش بریم تا ارگ قدم بزنیم؟", "Shall we walk to the Arg afterwards?"],
    ["بریم، شب‌ها خیلی قشنگه.", "Let's. It's beautiful at night."],
  ],
  bread: [
    ["سلام، دو تا سنگک لطفاً.", "Good morning. Two sangak, please."],
    ["سلام، صبح بخیر! الان از تنور درمیاد.", "Good morning! They're just coming out of the oven."],
    ["به به، چه بویی!", "Mmm, what a smell!"],
    ["نوش جان، مواظب باش داغه.", "Enjoy! Careful, it's hot."],
  ],
  hotel: [
    ["سلام، به هتل چمران خوش اومدید!", "Hello, welcome to the Chamran Hotel!"],
    ["سلام، یه اتاق رو به باغ‌ها دارید؟", "Hello. Do you have a room facing the gardens?"],
    ["بله، طبقه‌ی هجدهم. این هم کلیدتون.", "Yes, on the eighteenth floor. Here is your key."],
    ["ممنون. رستوران بالا تا کی بازه؟", "Thank you. How late is the restaurant upstairs open?"],
  ],
  teahouse: [
    ["یه قوری چایی دیگه بگیریم؟", "Shall we get another pot of tea?"],
    ["آره، با نبات لطفاً.", "Yes, with rock sugar please."],
    ["این‌جا آدم زمان از دستش در می‌ره.", "You lose track of time in here."],
    ["تازه هنوز فرش‌ها رو ندیدیم!", "And we haven't even seen the carpets yet!"],
  ],
};
const NAMES = Object.keys(CONVERSATIONS);
/** Turns per second, and the share of a turn that is spoken. */
const RATE = 0.175, SPOKEN = 0.84;

/** Where a conversation has got to: whose turn it is, whether they are speaking, and whether goods change hands. */
export function turnOf(name: string, clock: number) {
  const t = clock * RATE + NAMES.indexOf(name) * 0.37, n = Math.floor(t), lines = CONVERSATIONS[name];
  return { part: n % 2, speaking: t - n < SPOKEN, line: lines[n % lines.length], handing: n % 4 === 3 };
}
