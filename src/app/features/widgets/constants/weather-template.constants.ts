/** Local Imports */
import { WeatherTemplateDay, WeatherTemplateStyle } from '../interfaces/widgets.interfaces';

/** Width of the screen the weather template is drawn for, in pixels. */
export const WEATHER_TEMPLATE_WIDTH: number = 1920;

/** Height of the screen the weather template is drawn for, in pixels. */
export const WEATHER_TEMPLATE_HEIGHT: number = 1080;

/** Text replaced by the template data when the page is built. */
export const WEATHER_TEMPLATE_DATA_TOKEN: string = '__WEATHER_DATA__';

/** Look of the default weather template (Weather Template 2). */
export const WEATHER_TEMPLATE_STYLE: WeatherTemplateStyle = {
    backgroundImage:
        'https://n-compass-filestack.s3.amazonaws.com/VzIEhEtERXm0Gu09B4NK_Clouds_Weather_BG_1.jpeg',
    bannerDisplayImage:
        'https://n-compass-filestack.s3.amazonaws.com/91JLjQvyQMOacDJ7KnIw_Weather_Forecast_1.png',
    boxBackground: '#FFFFFF',
    dayTextColor: '#000000',
    descriptionColor: '#000000',
    fontFamily: 'Montserrat',
    footerDisplayImage: '',
    bannerDisplayImageSize: 500,
    footerDisplayImageSize: 500,
    tempHighColor: '#ca522e',
    tempLowColor: '#107bd3',
};

/** Address of the weather condition pictures. */
const WEATHER_ICON_BASE = 'https://n-compass-filestack.s3.us-east-2.amazonaws.com/jonathan/';

/** Sample forecast shown in the preview until a real forecast is fetched. Dummy data. */
export const WEATHER_TEMPLATE_SAMPLE_DAYS: WeatherTemplateDay[] = [
    {
        day: 'Wed',
        icon: `${WEATHER_ICON_BASE}fair.png`,
        highF: 52,
        lowF: 35,
        weather: 'Mostly Sunny',
    },
    {
        day: 'Thu',
        icon: `${WEATHER_ICON_BASE}pcloudy.png`,
        highF: 56,
        lowF: 40,
        weather: 'Partly Cloudy',
    },
    { day: 'Fri', icon: `${WEATHER_ICON_BASE}rain.png`, highF: 59, lowF: 51, weather: 'Rain' },
    {
        day: 'Sat',
        icon: `${WEATHER_ICON_BASE}pcloudyr.png`,
        highF: 66,
        lowF: 42,
        weather: 'Showers',
    },
    { day: 'Sun', icon: `${WEATHER_ICON_BASE}fair.png`, highF: 63, lowF: 44, weather: 'Sunny' },
];

/** Page of the default weather template; its data goes where {@link WEATHER_TEMPLATE_DATA_TOKEN} is. */
export const WEATHER_TEMPLATE_HTML: string = `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>Weather Template 2</title>
	<link rel="preconnect" href="https://fonts.googleapis.com">
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
	<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;700&family=Poppins:wght@400;600&family=Roboto:wght@400;700&display=swap" rel="stylesheet">
	<style>
		.d-flex { display: flex; }
		.flex-column { flex-direction: column; }
		.justify-content-center { justify-content: center; }
		.align-items-center { align-items: center; }
		body {
			overflow-y: hidden;
			background-color: #eaeaea;
			background-size: cover;
			background-position: center center;
			margin: 0;
			padding: 0;
		}
		div { box-sizing: border-box; }
		h2, h3, h4 { font-weight: 700; }
		.day { margin: 0 0 10px 0; font-size: 30px; }
		.w-100 { width: 100%; }
		.mh-100 { max-height: 100%; }
		.temp { margin: 10px 0 15px 0; font-size: 35px; }
		.description { margin: 0; font-size: 17px; }
		.box {
			box-shadow: 0 14px 28px rgba(0,0,0,0.25), 0 10px 10px rgba(0,0,0,0.22);
			border-radius: 10px;
			padding: 25px 15px;
			flex-basis: 25%;
		}
		.vh-100 { height: 100vh; }
		.text-center { text-align: center; }
		.banner-container { margin-top: 30px; height: 25vh; }
		.feed-content-container { height: 50vh; }
		.footer-container { margin-bottom: 30px; height: 25vh; }
		@media only screen and (min-width: 1600px) {
			.box { border-radius: 10px; padding: 30px 25px; }
			.temp { margin: 10px 0 15px 0; font-size: 48px; }
			.day { font-size: 38px; }
		}
	</style>
</head>
<body>
	<div class="vh-100 d-flex flex-column justify-content-center">
		<div id="banner" class="banner-container d-flex justify-content-center mh-100"></div>
		<div class="feed-content-container d-flex flex-column justify-content-center align-items-center">
			<div id="row-items" class="d-flex justify-content-center w-100"></div>
		</div>
		<div id="footer" class="footer-container d-flex justify-content-center mh-100"></div>
	</div>
	<script>
		const weatherData = ${WEATHER_TEMPLATE_DATA_TOKEN};

		function addImage(targetId, className, src, size) {
			if (!src) return;
			const img = document.createElement('img');
			img.className = className;
			img.src = src;
			img.alt = '';
			img.style.cssText = 'max-height: 100%; max-width: 100%; width: ' + size + 'px;';
			document.getElementById(targetId).appendChild(img);
		}

		function constructLayout() {
			const body = document.body;
			body.style.backgroundImage = 'url(' + weatherData.backgroundImage + ')';
			body.style.fontFamily = weatherData.fontFamily + ', sans-serif';
			addImage('banner', 'banner-image', weatherData.bannerDisplayImage, weatherData.bannerDisplayImageSize);
			addImage('footer', 'footer-image', weatherData.footerDisplayImage, weatherData.footerDisplayImageSize);

			let flex = '0 1 20%', maxWidth = '';
			switch (weatherData.displayDaysItems.length) {
				case 1: flex = '0 1 50%'; maxWidth = '400px'; break;
				case 2: flex = '0 1 40%'; maxWidth = '400px'; break;
				case 3: flex = '0 1 30%'; maxWidth = '400px'; break;
				case 5: flex = '0 1 18%'; break;
				default: flex = '0 1 20%';
			}

			const row = document.getElementById('row-items');
			weatherData.displayDaysItems.forEach(function (i) {
				const item = document.createElement('div');
				item.className = 'text-center';
				item.style.cssText = 'margin: 0 15px; flex: ' + flex + ';' + (maxWidth ? ' max-width: ' + maxWidth + ';' : '');
				item.innerHTML =
					'<div class="box" style="background-color: ' + weatherData.boxBackground + '">' +
						'<h2 class="day" style="color: ' + weatherData.dayTextColor + '">' + i.day + '</h2>' +
						'<div><img src="' + i.icon + '" alt=""></div>' +
						'<h3 class="temp">' +
							'<span style="color: ' + weatherData.tempHighColor + '">' + i.temp_high + '</span> / ' +
							'<span style="color: ' + weatherData.tempLowColor + '">' + i.temp_low + '</span>' +
						'</h3>' +
						'<h4 style="color: ' + weatherData.descriptionColor + '" class="description">' + i.weather + '</h4>' +
					'</div>';
				row.appendChild(item);
			});
		}
		constructLayout();
	</script>
</body>
</html>`;
