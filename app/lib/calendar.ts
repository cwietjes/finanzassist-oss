
export function generateIcsContent(title: string, date: string, description: string): string {
    // Format date to YYYYMMDD
    const formatDate = (dateStr: string) => {
        const d = new Date(dateStr);
        return d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    };

    const now = formatDate(new Date().toISOString());
    const eventDate = formatDate(date);

    // Create a 14-day reminder alarm
    const alarm = `BEGIN:VALARM
TRIGGER:-P14D
ACTION:DISPLAY
DESCRIPTION:Reminder: ${title} warranty expires in 14 days
END:VALARM`;

    return `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//MeinFinanzAssist//Warranty Calendar//EN
BEGIN:VEVENT
UID:${now}-${Math.random().toString(36).substr(2, 9)}@meinfinanzassist.com
DTSTAMP:${now}
DTSTART;VALUE=DATE:${eventDate.substring(0, 8)}
DTEND;VALUE=DATE:${eventDate.substring(0, 8)}
SUMMARY:${title} - Ablauf Garantie
DESCRIPTION:${description}
${alarm}
END:VEVENT
END:VCALENDAR`;
}
