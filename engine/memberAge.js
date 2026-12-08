// Birth dates already recorded for the career simulation.
const birthdays = {
  '岩立沙穂': '1994-10-04',
  '福岡聖菜': '2000-08-01',
  '向井地美音': '1998-01-29',
  '小栗有以': '2001-12-26',
  '倉野尾成美': '2000-11-08',
  '下尾みう': '2001-04-03',
  '髙橋彩音': '1997-12-30',
  '永野芹佳': '2001-03-27',
  '橋本陽菜': '2000-05-25',
  '行天優莉奈': '1999-03-14',
  '千葉恵里': '2003-10-27',
  '鈴木くるみ': '2004-09-02',
  '田口愛佳': '2003-12-12',
  '長友彩海': '2000-11-02',
  '武藤小麟': '2000-07-22',
  '山内瑞葵': '2001-09-20',
  '黒須遥香': '2001-02-28',
  '山根涼羽': '2000-08-11',
  '大盛真歩': '1999-12-05',
  '坂川陽香': '2006-10-07',
  '徳永羚海': '2006-10-01',
};

export function memberBirthDate(member) {
  return member.profile?.birthDate ?? birthdays[member.profile?.name_ja?.replace(/\s/g, '')];
}

export function memberAge(member, date) {
  const birth = memberBirthDate(member);
  if (!birth || !date) return null;
  return Number(date.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(date.slice(5, 10) < birth.slice(5, 10));
}
