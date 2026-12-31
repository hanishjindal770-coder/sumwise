import { converterCalc } from '../lib/units';
import { converterPage } from '../lib/converter-pages';

export const calc = converterCalc('data');
export const page = converterPage('data', {
  slug: 'data-storage-converter',
  name: 'Data Storage Converter',
  title: 'Data Storage Converter: KB, MB, GB, TB & Bits',
  description: 'Free data storage converter for bits, bytes, KB, MB, GB and TB, plus binary units KiB, MiB, GiB and TiB. See why a 1 TB drive shows as 931 GB.',
  intro: 'Convert between bits, bytes, kilobytes, megabytes, gigabytes and terabytes, in both decimal and binary units.',
  aliases: ['mb to gb', 'gb to mb', 'kb to mb', 'bytes converter', 'file size', 'gigabytes', 'megabytes', 'tb to gb'],
  about: [
    {
      heading: 'Decimal and binary units',
      html: `<p>There are two systems for counting bytes. <strong>Decimal units</strong> step by 1,000: a kilobyte (KB) is 1,000 bytes, a megabyte (MB) is 1,000,000 and a gigabyte (GB) is 1,000,000,000. Drive makers, phone makers and network providers use these.</p>
<p><strong>Binary units</strong> step by 1,024: a kibibyte (KiB) is 1,024 bytes, a mebibyte (MiB) is 1,048,576 and a gibibyte (GiB) is 1,073,741,824. Windows reports sizes in binary units but labels them KB, MB and GB, which is the source of most confusion.</p>`,
    },
    {
      heading: 'Why a 1 TB drive shows 931 GB',
      html: `<p>A drive sold as 1 TB holds 1,000,000,000,000 bytes. Windows divides by 1,024 three times and shows 931 “GB”, which is really 931 GiB. Nothing is missing. macOS and most Linux file managers use decimal units, so the same drive shows as 1 TB there.</p>
<p>Internet speeds are quoted in <strong>bits</strong> per second, not bytes. There are 8 bits in a byte, so a 100 Mbps connection downloads at most 12.5 megabytes per second.</p>`,
    },
  ],
  faqs: [
    { q: 'How many MB are in a GB?', a: 'There are 1,000 megabytes in a gigabyte in decimal units, the standard used for storage and data plans. In binary units, 1 GiB is 1,024 MiB.' },
    { q: 'How many GB are in a TB?', a: 'There are 1,000 gigabytes in a terabyte. In binary units, 1 TiB is 1,024 GiB.' },
    { q: 'What is the difference between a bit and a byte?', a: 'A byte is 8 bits. Storage is measured in bytes (B) and connection speed in bits per second (b), so a lowercase b means bits and an uppercase B means bytes.' },
    { q: 'How many photos fit in 1 GB?', a: 'It depends on the camera. At around 3 to 4 MB per photo, typical for a 12-megapixel phone picture, 1 GB holds roughly 250 to 330 photos.' },
    { q: 'Is 1 KB 1,000 or 1,024 bytes?', a: 'By the international standard, 1 KB is 1,000 bytes and 1 KiB is 1,024 bytes. Some software still uses KB to mean 1,024 bytes.' },
  ],
  related: ['length-converter', 'percentage-calculator', 'time-duration-calculator', 'scientific-notation-calculator'],
});
