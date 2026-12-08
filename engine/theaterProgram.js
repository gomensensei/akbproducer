// One regular session per selected date, drawn from the official July programme.
// https://www.akb48.co.jp/news/detailpage/462518629/
// https://cdn.akb48.co.jp/news/detailpage/463634696/
// https://cdn.akb48.co.jp/news/detailpage/466123669
const kokokara = 'ここからだ', reset = 'RESET', mirai = 'そこに未来はある', teTsuna = '手をつなぎながら';
const castSize = title => [kokokara,mirai].includes(title) ? 16 : 8;
const openingWeeks = {
  '2026-06-30': [
    [1,kokokara,'19:00'], [2,reset,'18:30'], [3,reset,'18:30'],
    [4,reset,'13:00'], [5,kokokara,'13:00'], [6,reset,'18:30'],
  ],
  '2026-07-07': [
    [0,kokokara,'18:30'], [1,mirai,'19:00'], [2,reset,'18:30'],
    [3,kokokara,'18:30'], [4,kokokara,'13:00'], [5,reset,'13:00'],
  ],
  '2026-07-14': [
    [0,reset,'18:30'], [1,reset,'19:00'], [2,reset,'18:30'], [3,reset,'18:30'], [4,teTsuna,'13:00'],
  ],
  '2026-07-21': [
    [0,kokokara,'18:30'], [2,teTsuna,'18:30'], [3,reset,'18:30'],
    [4,kokokara,'13:00'], [5,teTsuna,'13:00'], [6,teTsuna,'18:30'],
  ],
};
const repertoire = [kokokara,reset,mirai,teTsuna,kokokara,'ただいま 恋愛中'];
export function theaterWeek(start, week) {
  const official = openingWeeks[start.slice(0,10)];
  const slots = official || Array.from({length:week % 2 ? 6 : 5}, (_,index) => [
    index+1, repertoire[(week+index) % repertoire.length],
  ]);
  return slots.map(([offset,title,curtain]) => {
    const day = new Date(start.slice(0,10) + 'T12:00:00Z');
    day.setUTCDate(day.getUTCDate()+offset);
    const weekend = [0,6].includes(day.getUTCDay());
    return {date:day.toISOString().slice(0,10),title,size:castSize(title),time:curtain || (weekend ? '13:00' : '18:30')};
  });
}
export function eveningBill(slot, size) {
  return slot?.size === size ? slot.title : size === 16 ? kokokara : reset;
}
