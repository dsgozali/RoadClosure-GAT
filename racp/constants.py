"""Django-side copy of the display and calculation constants."""

DAY_NAMES = ["Weekday", "SAT", "SUN"]
WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI"]
WEEKENDS = ["SAT", "SUN"]
HOURS_LABEL = [
    '12-1am', '1-2am', '2-3am', '3-4am', '4-5am', 
    '5-6am', '6-7am', '7-8am', '8-9am', '9-10am', 
    '10-11am', '11-12pm', '12-1pm', '1-2pm', '2-3pm', 
    '3-4pm', '4-5pm', '5-6pm', '6-7pm', '7-8pm', 
    '8-9pm', '9-10pm', '10-11pm', '11-12am'
]
COLOR_MAP = {
    1: "#dfeef8",
    2: "#e9dcc6",
    3: "#f7b267",
    4: "#d9534f",
}

DB_ALIAS = {
    "tas": "SW_SITE",
    "tap": "SW_SITE",
    "tasp": "SW_SITE",
    "ta_vol": "TA_VOL",
}

DIST_IDS = {
    401: "Central West",
    402: "Darling Downs",
    403: "Far North",
    404: "Fitzroy",
    405: "Mackay/ Whitsunday",
    406: "Metropolitan",
    407: "North Coast",
    408: "Northern",
    409: "North West",
    410: "South Coast",
    411: "South West",
    412: "Wide Bay/ Burnett"
}

POINT_ROAD_COLS = [
    'site_id', 
    'site_type',
    'description',
    'description_start',
    'description_end',
    'description_segpoint',  
    'dist_id', 
    'point_id_start', 
    'point_id_segpoint', 
    'point_id_end', 
    'pt_start', 
    'pt_segpoint', 
    'pt_end', 
    'road_geo',
    'road_name', 
    'rsect_id_start', 
    'rstatus_id_start', 
    'shape_Leng', 
    'site_id_id', 
    'tdist_start',
    'tdist_segpoint',
    'tdist_end', 
    'SITE_ID', 
    'ROAD_NAME', 
    'ROAD_SECTION_ID'
]
static_road = "U14: Gympie Arterial Road"
static_region = "Metropolitan"

HEADER_H = 34
FOOTER_H = 26
MARGIN = 24

LEGEND_TEXT = (
    "Legend: 1 = light blue, 2 = light brown, 3 = orange, 4 = red. "
)
SAMPLE_ROADS = [
    "Aster Road",
    "Cedar Avenue",
    "Hawthorn Street",
    "Mango Crescent",
    "River Place",
]

