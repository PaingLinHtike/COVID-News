@php
$paths = [
    'chat'=>'M21 11a8 8 0 0 1-8 8H7l-4 3V11a8 8 0 0 1 18 0 M7 10h10 M7 14h6',
    'grid'=>'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    'review'=>'M9 5H5v16h14V5h-4 M9 3h6v4H9z M8 14l3 3 5-6',
    'article'=>'M6 3h12v18H6z M9 7h6 M9 11h6 M9 15h4',
    'source'=>'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M3 12h18 M12 3c-5 5-5 13 0 18 M12 3c5 5 5 13 0 18',
    'users'=>'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
    'activity'=>'M3 12h4l3-8 4 16 3-8h4',
    'arrow'=>'M5 12h14 M13 6l6 6-6 6',
    'plus'=>'M12 5v14 M5 12h14',
    'refresh'=>'M20 7v5h-5 M4 17v-5h5 M5 8a8 8 0 0 1 14-3l1 2 M19 16a8 8 0 0 1-14 3l-1-2',
    'logout'=>'M9 3H4v18h5 M10 12h11 M16 7l5 5-5 5',
    'search'=>'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M15 15l6 6',
    'check'=>'M5 12l4 4L19 6',
    'close'=>'M6 6l12 12 M6 18L18 6',
    'menu'=>'M4 6h16 M4 12h16 M4 18h16',
    'external'=>'M14 3h7v7 M21 3L10 14 M10 3H3v18h18v-7',
    'shield'=>'M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6z M8 12l3 3 5-6',
];
@endphp
<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="{{ $paths[$name] ?? $paths['grid'] }}"/></svg>
