from functools import lru_cache
from io import BytesIO
import re
import geopandas as gpd
from shapely.geometry import Point
from shapely import from_wkt
import os
import numpy as np
import geopandas as gpd
import polars as pl
import pandas as pd
from django.conf import settings
from urllib.parse import urlencode
from django.urls import reverse
from reportlab.lib import colors
from reportlab.lib.pagesizes import landscape, letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    PageBreak,
    PageTemplate,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
    Flowable
)
from reportlab.lib.enums import TA_LEFT

from .constants import DB_ALIAS, HOURS_LABEL, DIST_IDS, DAY_NAMES, HEADER_H, SAMPLE_ROADS, WEEKDAYS, WEEKENDS, COLOR_MAP, MARGIN, FOOTER_H, POINT_ROAD_COLS, FOOTER_NOTES
from .helpers.geoutils import render_geo, match_road, ckdnearest
from racp.models import get_TA_volume, get_TA_volume_road, TaSite, TaPoints, TaSitePoints

PAGE_W, PAGE_H = landscape(letter)

TRAFFIC_WORKBOOK = (
    settings.BASE_DIR / "assets" / "qld-traffic-data-average-by-hour-by-day-2025.xlsx"
)
ROAD_SHAPEFILE = settings.BASE_DIR / "assets" / "QLD_CTRL" / "QLD_CTRL.shp"

POINT_ROAD_MAPPER = settings.BASE_DIR / "assets" / "2025_POINT-ROAD-Map.csv"

POINT_SHAPEFILE = settings.BASE_DIR / "assets" / "TA_POINTS_reference" / "TA_POINTS_reference.shp"

def _hour_number(value):
    hour = int(value) % 24
    return hour


def sort_time_labels(hour_columns):
    hours = {hour: x for x, hour in enumerate(HOURS_LABEL)}
    return sorted(hour_columns, key=lambda x: hours[x])

def display_hour_label(value):
    """Convert workbook hour labels to the same labels used in the matrix."""
    text = str(value).strip()
    normalized = re.fullmatch(r"(\d{1,2})\s*(?:to|-)\s*(\d{1,2})", text, re.IGNORECASE)
    if normalized:
        start, end = (_hour_number(part) for part in normalized.groups())
        end_suffix = "am" if end < 12 else "pm"
        start_display = str(start % 12 or 12)
        end_display = str(end % 12 or 12)
        if start == 11:
            end_suffix = "pm"
        elif start == 23:
            end_suffix = "am"
        return f"{start_display}-{end_display}{end_suffix}"

    normalized = re.fullmatch(
        r"(\d{1,2})(?::00)?\s*(am|pm)\s*(?:to|-)\s*(\d{1,2})(?::00)?\s*(am|pm)",
        text,
        re.IGNORECASE,
    )
    if normalized:
        start, _, end, end_period = normalized.groups()
        return f"{int(start)}-{int(end)}{end_period.lower()}"

    if re.fullmatch(r"\d{1,2}-\d{1,2}(?:am|pm)", text, re.IGNORECASE):
        return text.lower()
    return text


def _sample_traffic_data():
    rows = []
    for road_index, road in enumerate(SAMPLE_ROADS):
        for direction_index, direction in enumerate(("WB", "EB")):
            for hour in range(24):
                values = {
                    day: 250 + (road_index * 100) + (direction_index * 50) + (hour * 10) + day_index * 30
                    for day_index, day in enumerate(WEEKDAYS + WEEKENDS)
                }
                rows.append(
                    {
                        "ROAD_Details": f"AA: {road}",
                        "ROAD_NAME": road,
                        "DESCRIPTION": "Sample access",
                        "GAZETTAL_DIRECTION": direction,
                        "HOUR": f"{hour} to {(hour + 1) % 24}",
                        "REGION_NAME": "Sample Region",
                        **values,
                    }
                )
    frame = pl.DataFrame(rows)
    frame_meta = {}

    frame_meta["source"] = "Sample fallback data"
    return frame

def combine_pt(row):
    return Point(row['latitude'], row['longitude'])


@lru_cache(maxsize=1)
def load_snowflake_data(road=None, region=None, year=2025):
    """Load remote (snowflake) data for the latest one"""
    print(f"MODE!!! = {road} {region}")
    # # print("START..")
    # tasp = TaSitePoints.objects.using(DB_ALIAS['tasp'])
    # tasp_df = pl.DataFrame(list(tasp.values()), infer_schema_length=None)
    # # print(f"tasp = {tasp_df.columns}")

    # unique_sites = tasp_df['site_id_id'].unique().to_list()
    # st_points = tasp_df['start_point_id'].unique().to_list()
    # end_points = tasp_df['end_point_id'].unique().to_list()

    # tas = TaSite.objects.using(DB_ALIAS['tas']).select_related("site_id").filter(site_id__in=unique_sites).values()
    # tas_df = pl.DataFrame(list(tas.values()), infer_schema_length=None)
    # tap = TaPoints.objects.using(DB_ALIAS['tap']).select_related("point_id").exclude(latitude__isnull=True).exclude(longitude__isnull=True).filter(Q(point_id__in=st_points) | Q(point_id__in=end_points)).values()
    # tap = tap.exclude(latitude__isnull=True).exclude(longitude__isnull=True)
    # tap_df = pl.DataFrame(list(tap.values()), infer_schema_length=None)

    # tas_tasp = tasp_df.join(tas_df, left_on="site_id_id", right_on="site_id", how='inner')
    # tas_p = tas_tasp.join(tap_df, left_on="point_id_id", right_on="point_id", how="left")
    # # print(f"TASP = {tas_p.head()}")

    # # print(f"NEW WAY COLS=== {tas_p.columns}")
    # tas_p = tas_p.to_pandas()
    # tas_p = tas_p.dropna(subset=['latitude', 'longitude'])

    # tas_p['pt'] = tas_p[['latitude', 'longitude']].apply(lambda x: Point(x['latitude'], x['longitude']), axis=1)
    # # print(f"tas_p TAIL = {tas_p.tail()}")
    # # rsect_ids = list(tas_p['rsect_id'].unique())
    # # roads = pl.DataFrame()
    # # for rsect_id in rsect_ids:
    # #     road = get_DIM_static(rsect_id)
    # #     # print(f"ROAD = {road.values()}")
    # #     roads = pl.concat([roads, pl.DataFrame(list(road.values()))])

    # # # roads_geo = pl.DataFrame(roads)
    # # print(f"GEO = {roads.columns}")
    # # print(f"ROADS = {roads[0]}")

    # # print(roads_geo)
    

    # # tap = TaPoints.objects.using(DB_ALIAS['tap']).exclude(latitude__isnull=True).exclude(longitude__isnull=True)
    # # tap_df = pl.DataFrame(list(tap.values()))
    # # tap_df = tap_df.to_pandas()
    # # tap_df['pt'] = tap_df[['latitude', 'longitude']].apply(lambda x: Point(x['latitude'], x['longitude']), axis=1)

    # # print(f"COLS gpd = {gpd_pt.columns}")

    # roads = load_road_geometries()
    # # # print(gpd_pt.columns)
    # # # print(roads.columns)
    # # # print(f"pt = {gpd_pt.shape}")
    # # # print(f"ROADS = {roads.shape}")
    # # # print(roads.crs)
    # # # print(gpd_pt.crs)

    # # # # road_cols = ['street', 'road_name', 'carrway', 'shape_Leng', 'ROAD_NAM_1', 'DESC', 'SITE_ID']
    # # # pt_cols = list(gpd_pt.columns)
    # # # print(f"LIST = {pt_cols}")
    # # # # comb_gpd = gpd.sjoin_nearest(gpd_pt.to_crs("EPSG:7856"), roads.to_crs("EPSG:7856"), how="left", distance_col="dist_m")
    # # # print(comb_gpd.columns)
    # # # # comb_gpd = comb_gpd[pt_cols + road_cols].to_crs("EPSG:4326")
    # # # print("-"*60)

    # # points = list(comb_gpd['point_id'].unique())
    # # tas = TaSite.objects.using(DB_ALIAS['tas']).select_related("point_id").filter(point_id__in=points).values()
    # # tas = pl.DataFrame(list(tas), infer_schema_length=None)
    # # # print('-'*60)
    # # sites = tas['site_id'].unique().to_list()
    # # tasp = TaSitePoints.objects.using(DB_ALIAS['tasp']).select_related("site_id").filter(site_id__in=sites).values()
    # # tasp = pl.DataFrame(list(tasp), infer_schema_length=None)
    # # # print(f"TASP = {tasp}")
    # # # print('-'*60)
    # # # print(f"TAS = {tas.head()}")
    # # tas_p = tasp.join(tas, left_on="site_id_id", right_on="site_id", how='inner')
    # traff_wb = pd.read_excel(TRAFFIC_WORKBOOK)
    # # tas_p = tas_p.to_pandas()
    # # print(f"TASP = {tas_p.columns}")
    # tas_p = tas_p.merge(traff_wb[['SITE_ID', 'ROAD_NAME', 'ROAD_SECTION_ID']], left_on="site_id_id", right_on="SITE_ID", how="inner")
    # # print(f"MERGED = {tas_p.tail()}\n{tas_p.iloc[0]}")
    # gpd_pt = gpd.GeoDataFrame(tas_p, crs="EPSG:4326", geometry=tas_p['pt'])
    # gpd_pt = gpd_pt.drop(columns=['pt'])
    # # print(gpd_pt.iloc[0])
    # comb_static = ckdnearest(gpd_pt, roads)

    # # print("-"*60)
    # # print(tas_p.columns)
    # # # print(comb_gpd.columns)
    # # # print("60"*10)
    # # comb_static = comb_gpd.merge(tas_p, left_on="point_id", right_on="point_id_id", how="inner")
    # # print('-'*60 + "\nCOMB_STATIC")
    # # print(comb_static.head())
    # # print(comb_static.shape)
    # print(f"COMB_COLS = {comb_static.columns}")
    # unique_sites = list(comb_static['site_id_id'].unique())
    # # print(f"USITE are {unique_sites}")
    # ta_vol = get_TA_volume(unique_sites)

    # frame = pl.DataFrame(list(ta_vol), infer_schema_length=None)
    # frame = frame.to_pandas()
    # frame = frame.merge(comb_static[['dist_id', 'ROAD_NAME', 'ROAD_SECTION_ID', 'shape_Leng', 'site_id_id', 'site_type', 'description']], left_on="ta_road_site_id", right_on="site_id_id", how="inner")

    # return frame

    tap = TaPoints.objects.using(DB_ALIAS['tap']).exclude(latitude__isnull=True).exclude(longitude__isnull=True)
    tap_df = pl.DataFrame(list(tap.values()))
    tap_df = tap_df.to_pandas()
    tap_df['pt'] = tap_df[['latitude', 'longitude']].apply(lambda x: Point(x['latitude'], x['longitude']), axis=1)

    gpd_pt = gpd.GeoDataFrame(tap_df, crs="EPSG:4326", geometry=tap_df['pt'])
    gpd_pt = gpd_pt.drop(columns=['pt'])
    roads = load_road_geometries()
    comb_gpd = ckdnearest(gpd_pt, roads)

    points = list(comb_gpd['point_id'].unique())
    tas = TaSite.objects.using(DB_ALIAS['tas']).select_related("point_id").filter(point_id__in=points).values()
    tas = pl.DataFrame(list(tas), infer_schema_length=None)
    # print('-'*60)
    if road and region:
        dist_id = next((k for k, v in DIST_IDS.items() if v == region), None)
        tasp = TaSitePoints.objects.using(DB_ALIAS['tasp']).select_related("dist_id").filter(dist_id__in=[dist_id]).values()
    else:
        sites = tas['site_id'].unique().to_list()
        tasp = TaSitePoints.objects.using(DB_ALIAS['tasp']).select_related("site_id").filter(site_id__in=sites).values()
    tasp = pl.DataFrame(list(tasp), infer_schema_length=None)
    
    tas_p = tasp.join(tas, left_on="site_id_id", right_on="site_id", how='inner')
    traff_wb = pd.read_excel(TRAFFIC_WORKBOOK)
    tas_p = tas_p.to_pandas()
    tas_p = tas_p.merge(traff_wb[['SITE_ID', 'ROAD_NAME', 'ROAD_SECTION_ID']], left_on="site_id_id", right_on="SITE_ID", how="right")

    comb_static = comb_gpd.merge(tas_p, left_on="point_id", right_on="point_id_id", how="inner")
    ta_vol = None
    if road and region:
        road = road.upper()
        comb_static = comb_static.loc[(comb_static['ROAD_NAME'] == road) | (comb_static['ROAD_SECTION_ID'] == road.split(": ")[0])]
        unique_sites = list(comb_static['site_id_id'].unique())
        ta_vol = get_TA_volume_road(unique_sites)
    else:
        unique_sites = list(comb_static['site_id_id'].unique())
        ta_vol = get_TA_volume(unique_sites)

    frame = pl.DataFrame(list(ta_vol), infer_schema_length=None)
    # frame = frame.with_columns(
    #     pl.col("time_start_15_min_window_aest").dt.replace_time_zone("UTC").alias("time_start_15_min_window_utc")
    # )
    # frame = frame.with_columns(
    #     pl.col("time_start_15_min_window_aest").dt.convert_time_zone("Australia/Brisbane").alias("time_start_15_min_window_aest")
    # )
    # frame = frame.with_columns(
    #     pl.col("time_start_15_min_window_aest").dt.hour().alias("hour")
    # ) 
    frame = frame.to_pandas()
    if "sum_volume" in frame.columns:
        frame['total_vol'] = frame['sum_volume']
    elif "avg_vol" in frame.columns:
        frame['total_vol'] = frame['avg_vol']
    elif "percentile85_vol" in frame.columns:
        frame['total_vol'] = frame['percentile85_vol']

    frame = frame.merge(comb_static[['dist_id_x', 'ROAD_NAME', 'ROAD_SECTION_ID', 'shape_Leng', 'site_id_id', 'site_type', 'description_x']], left_on="ta_road_site_id", right_on="site_id_id", how="inner")
    return frame

@lru_cache(maxsize=1)
def load_from_db(road=None, region=None, year=2025):
    """Load remote (snowflake) data for the latest one
    
    TA_SitePoints -> Shows all the points (Start/ End) using POINT_ID *-> START_POINT and POINT_ID *-> END_POINT
    TASP + TAP = TASPP -> Populate the start & end TAP's Lat/ Lon + PointID, DIST_ID, RSECT_ID, LINK_ID, TDIST, DESCRIPTION
    
    TASite -> shows all the sites location.
    TAS + TAP = TAPS -> Populate the TAS's latitude and longitude to find the coordinate in the line the site if located.
    TASPP + TAPS = TASPPS -> Generate the start, end, and site points 

    Find the closest Point lies in the Road and find the road name and linestring that combines the points into a road.
    TASPPS + GEO = TASPPG -> Merge the ROADNAME, RSECT_ID

    TASPPG + TAS -> 
    """
    print(f"FROM DB!! = {road} {region}")
    
    if road and region:
        dist_id = next((k for k, v in DIST_IDS.items() if v == region), None)
        tap = TaPoints.objects.using(DB_ALIAS['tap']).exclude(latitude__isnull=True).exclude(longitude__isnull=True).select_related("dist_id").filter(dist_id__in=[dist_id]).values()
    else:  
        tap = TaPoints.objects.using(DB_ALIAS['tap']).exclude(latitude__isnull=True).exclude(longitude__isnull=True)
    
    tap_df = pl.DataFrame(list(tap.values()))
    tap_df = tap_df.to_pandas()
    tap_df['pt'] = tap_df[['latitude', 'longitude']].apply(lambda x: Point(x['longitude'], x['latitude']), axis=1)
    points = list(tap_df['point_id'].unique())

    tasp = TaSitePoints.objects.using(DB_ALIAS['tasp']).select_related("start_point", "end_point").filter(start_point__in=points, end_point__in=points).values()
    # end_tasp = TaSitePoints.objects.using(DB_ALIAS['tasp']).select_related("end_point").filter(end_point__in=points).values()
    tasp_df = pl.DataFrame(list(tasp), infer_schema_length=None)
    tasp_df = tasp_df.to_pandas()
    taspp_df = tasp_df.merge(tap_df, left_on="start_point_id", right_on="point_id", how='left')
    taspp_df = taspp_df.merge(tap_df, left_on="end_point_id", right_on="point_id", how="left", suffixes=("_start", "_end"))

    sites = list(taspp_df['site_id_id'].unique())
    tas = TaSite.objects.using(DB_ALIAS['tas']).select_related("site_id").filter(site_id__in=sites).values()
    tas = pl.DataFrame(list(tas), infer_schema_length=None)
    tas_df = tas.to_pandas()
    cols = tap_df.columns
    cols = {col: f"{col}_segpoint" for col in cols}
    tap_df = tap_df.rename(columns=cols)

    tas_p_df = tas_df.merge(tap_df, left_on="point_id_id", right_on="point_id_segpoint", how="left")
    
    taspp_df = taspp_df.merge(tas_p_df, left_on="site_id_id", right_on="site_id", how="inner")
    roads = load_road_geometries()

    taspp_df2 = taspp_df.copy(deep=True)
    comb_gpd = taspp_df2.apply(match_road, roads=roads, axis=1)

    ## Possible points to be saved locally in static point file as a look up table.
    ## 1. Point Data: tap_df -> label with Point_Type to GeoDataFrame
    site_points = list(tas_df['point_id_id'].unique())
    tap_df['PointType'] = tap_df['point_id_segpoint'].apply(lambda x: 'Site' if x in site_points else 'Non-Site')
    tap_df = tap_df.rename(
        columns={
            "point_id_segpoint": "POINT_ID", 
            "dist_id_segpoint": "REGION_ID", 
            "rsect_id_segpoint": "ROAD_SECTION_ID",
            "link_id_segpoint": "LinkID",
            "tdist_segpoint": "TDIST",
            "u_date_segpoint": "UDATE",
            "point_inter_segpoint": "POINT_INTERPOLATE",
            "description_segpoint": "DESCRIPTION",
            "latitude_segpoint": "LATITUDE",
            "longitude_segpoint": "LATITUDE",     
            "pt_segpoint": "pt_segpoint"                     
        }
    )
    tap_gdf = gpd.GeoDataFrame(tap_df, crs="EPSG:4326", geometry=tap_df['pt_segpoint'])
    if 'pt_segpoint' in tap_gdf.columns:
        tap_gdf = tap_gdf.drop(columns=['pt_segpoint'])
    if not POINT_SHAPEFILE.is_file():
        tap_gdf.to_file(settings.BASE_DIR / "assets" / "TA_POINTS_reference")

    ## 2. Point - Road Data: comb_gpd -> remove duplicate, combine with TRAFFIC_WORKBOOK (for legacy names if missing data.) -> turn to geodataframe.
    traff_wb = pd.read_excel(TRAFFIC_WORKBOOK)
    comb_static = comb_gpd.merge(traff_wb[['SITE_ID', 'ROAD_NAME', 'ROAD_SECTION_ID']], left_on="site_id_id", right_on="SITE_ID", how="left")
    comb_static = comb_static[POINT_ROAD_COLS]
    comb_static = comb_static.groupby(['SITE_ID'], as_index=False).first()
    if not POINT_ROAD_MAPPER.is_file():
        comb_static.to_csv(settings.BASE_DIR / "assets" / f"{year}_POINT-ROAD-Map.csv")

    ## 3. Volume Data -> extract comb_gpd -> Road_name, RSECT_ID, DESCRIPTION and hourly basis.
    ta_vol = None
    if road and region:
        road = road.upper()
        comb_static = comb_static.loc[(comb_static['ROAD_NAME'] == road) | (comb_static['ROAD_SECTION_ID'] == road.split(": ")[0])]
        unique_sites = list(comb_static['site_id_id'].unique())
        ta_vol = get_TA_volume_road(unique_sites)
    else:
        unique_sites = list(comb_static['site_id_id'].unique())
        ta_vol = get_TA_volume(unique_sites)
    
    frame = pl.DataFrame(list(ta_vol), infer_schema_length=None)
    
    frame = frame.to_pandas()
    if "sum_volume" in frame.columns:
        frame['total_vol'] = frame['sum_volume']
    elif "avg_vol" in frame.columns:
        frame['total_vol'] = frame['avg_vol']
    elif "percentile85_vol" in frame.columns:
        frame['total_vol'] = frame['percentile85_vol']
    frame = frame.merge(comb_static[['dist_id', 'road_name', 'ROAD_NAME', 'ROAD_SECTION_ID', 'shape_Leng', 'site_id', 'site_type', 'description']], left_on="ta_road_site_id", right_on="site_id", how="inner")
    ## Next step -> Bypass this data fetch if (1), (2) saved is available.

    # taspp_df2 = taspp_df2.apply(render_geo, roads=roads, axis=1)
    return frame

@lru_cache(maxsize=1)
def load_traffic_data(road=None, region=None):
    """Load workbook data, falling back to a complete sample matrix schema."""
    frame_raw = load_from_db(road=road, region=region)
    # frame_raw = load_snowflake_data(road=road, region=region)
    frame = frame_raw.rename(columns={"ta_road_site_id": "SITE_ID", 'dist_id':'REGION_ID', "description": "DESCRIPTION", "tdist_segpoint": "tdist_site"})
    frame['GAZETTAL_DIRECTION'] = frame['code_t_gazettal_direction'].apply(lambda x: 'AGAINST GAZETTAL' if x == 'TA' else 'GAZETTAL')
    frame['HOUR'] = frame['hour'].apply(lambda x: f"{x} to {x+1}")
    frame['REGION_NAME'] = frame['REGION_ID'].apply(lambda x: DIST_IDS[x])
    frame['REGION'] = frame['REGION_ID'].apply(lambda x: f"{x} - {DIST_IDS[x]}")
    indices = ['SITE_ID', 'code_ta_traffic_class','sk_ta_traffic_class', 'REGION_ID', 'REGION_NAME', 'REGION', 'HOUR', 'ROAD_SECTION_ID', 'ROAD_NAME', 'site_type', 'DESCRIPTION', 'GAZETTAL_DIRECTION']
    
    frame['total_vol'] = frame['total_vol'].apply(lambda x: int(x))
    frame2 = frame.pivot_table(index = indices, columns="day_type", values="total_vol", aggfunc="mean").reset_index()  
    frame2['ROAD_Details'] = frame2[['ROAD_SECTION_ID', 'ROAD_NAME']].apply(lambda x: f"{x['ROAD_SECTION_ID']}: {x['ROAD_NAME']}",axis=1)
    # frame2[WEEKDAYS + WEEKENDS] = (frame2[WEEKDAYS + WEEKENDS].round().astype('Int64'))
    if len(frame2) > 1:
        try:
            frame_columns = [str(column).strip() for column in frame2.columns]
            required = {
                "ROAD_NAME",
                "GAZETTAL_DIRECTION",
                "HOUR",
                "DESCRIPTION",
                *WEEKDAYS,
                *WEEKENDS,
            }
            frame = pl.from_dataframe(frame2)
            if required.issubset(set(frame_columns)):
                return frame.fill_nan(None)
        except (OSError, ValueError, ImportError) as error:
            raise RuntimeError(f"Could not read traffic workbook {TRAFFIC_WORKBOOK}") from error
    return _sample_traffic_data()
    # print("TEST!")
    # if TRAFFIC_WORKBOOK.is_file():
    #     try:
    #         frame = pd.read_excel(TRAFFIC_WORKBOOK)
    #         frame = pl.from_pandas(frame)
    #         frame.columns = [str(column).strip() for column in frame.columns]
    #         required = {
    #             "ROAD_NAME",
    #             "GAZETTAL_DIRECTION",
    #             "HOUR",
    #             "DESCRIPTION",
    #             *WEEKDAYS,
    #             *WEEKENDS,
    #         }
    #         if required.issubset(set(frame.columns)):
    #             return frame.fill_nan(None)
    #     except (OSError, ValueError, ImportError) as error:
    #         raise RuntimeError(f"Could not read traffic workbook {TRAFFIC_WORKBOOK}") from error
    # return _sample_traffic_data()


def get_regions(frame=None):
    frame = frame if frame is not None else load_traffic_data()
    if "REGION_NAME" not in frame.columns:
        return []
    # return sorted(frame["REGION_NAME"].drop_nulls().unique().to_list())
    regions = sorted(frame["REGION_NAME"].drop_nulls().unique().to_list())
    # return regions
    ids = [f"{id} - {val}" for id, val in DIST_IDS.items() if val in regions]
    return ids


def get_road_data(frame=None, region=None):
    frame = frame if frame is not None else load_traffic_data()
    if region and "REGION" in frame.columns:
        frame = frame.filter(pl.col("REGION") == region)
    return frame


def get_road_names(frame=None, region=None):
    selected = get_road_data(frame, region)
    # selected = selected.with_columns(pl.concat_str([pl.col("ROAD_SECTION_ID"), pl.lit(": "), pl.col("ROAD_NAME")], separator="").alias("ROAD_Details"))
    return sorted(selected["ROAD_Details"].drop_nulls().unique().to_list())

def lane_closure_logic(x):
    """
    To apply lane closure logic.
    """
    return x.quantile(0.85)

def _quantile(values):
    # return float(pd.Series(values, dtype="float64").quantile(0.85))
    return values.with_columns(pl.col("DAYNAMES").map_elements(lane_closure_logic))


def _lane_count(percentile):
    res = int(percentile // 1000) + 1 if percentile else 1
    return 4 if res > 4 else res


def build_matrix_group(frame, description, direction, show_volume=False):
    """Build the weekday/Saturday/Sunday lane matrix for one road direction."""
    subset = frame.filter(
        (pl.col("DESCRIPTION") == description) 
        & (pl.col("GAZETTAL_DIRECTION") == direction)
    ).clone()
    hours = sorted(
        subset["HOUR"].drop_nulls().unique().to_list(),
        key=lambda item: int(re.match(r"\s*(\d+)", str(item)).group(1))
        if re.match(r"\s*(\d+)", str(item))
        else 100,
    )
    if subset.is_empty():
        return [
            {
                "Direction": direction,
                "Day-HR": day,
                **{display_hour_label(hour): 1 for hour in frame["HOUR"].drop_nulls().unique()},
            }
            for day in DAY_NAMES
        ]

    rows = []
    for day in DAY_NAMES:
        columns = [day] if day in WEEKENDS else WEEKDAYS
        values = subset.with_columns(pl.concat_list(columns).alias("DAYNAMES"))
        values = values.with_columns(pl.col("DAYNAMES").map_elements(lane_closure_logic))
        row = {"Direction": direction, "Day-HR": day}
        for hour in hours:
            label = display_hour_label(hour)
            # values_frame = subset.loc[subset["HOUR"] == hour, columns]
            if hour in values['HOUR']:
                values_frame = values.filter(pl.col("HOUR") == hour).select("DAYNAMES").mean()
                vol_item = values_frame.item()
                if show_volume:
                    row[label] = vol_item if vol_item else 0
                else:
                    row[label] = _lane_count(vol_item) if vol_item else 0
            else:
                row[label] = 0
        rows.append(row)
    return rows


def build_matrix(frame, road, road_geo, show_volume=False):
    """Assemble direction matrices for every description associated with a road. ASSUME: road_geo => shapefile for each individual roads."""
    road_frame = frame.filter(pl.col("ROAD_Details") == road)
    descriptions = sorted(road_frame["DESCRIPTION"].drop_nulls().unique().to_list())
    directions = sorted(road_frame["GAZETTAL_DIRECTION"].drop_nulls().unique().to_list())
    matrices = []
    for description in descriptions:
        site = road_frame.filter(pl.col("DESCRIPTION") == description).get_column("SITE_ID").unique()[0]
        if site:
            geo = road_geo.loc[road_geo['SITE_ID'] == site]
            if len(geo) > 0:
                lat = road_geo.loc[road_geo['SITE_ID'] == site]['LATITUDE'].iloc[0]
                lon = road_geo.loc[road_geo['SITE_ID'] == site]['LONGITUDE'].iloc[0]
            else:
                pass
        rows = []
        for direction in directions:
            rows.extend(build_matrix_group(road_frame, description, direction, show_volume))
        hour_columns = sorted(
            {key for row in rows for key in row if key not in {"Direction", "Day-HR"}},
            key=lambda label: next(
                (index for index, hour in enumerate(road_frame["HOUR"]) if display_hour_label(hour) == label),
                100,
            ),
        )
        hour_columns = sort_time_labels(hour_columns)
        matrices.append(
            {
                "description": description,
                "SITE_ID": site,
                "columns": ["Direction", "Day-HR", *hour_columns],
                "rows": rows,
                "latitude": lat if lat else 0,
                "longitude": lon if lon else 0
            }
        )
    return matrices

def edify_matrices(context, selected_road, matrices):
    for matrix_data in matrices:
        query = urlencode({
            "road": selected_road,
            "region": context['region']
        })
        matrix_data['map_url'] = f"{reverse('racp:home')}?{query}"
        matrix_data["display_rows"] = []
        for row in matrix_data["rows"]:
            cells = []
            for hour in matrix_data["columns"][2:]:
                value = row.get(hour, "")
                query = urlencode(
                    {
                        "region": context["region"],
                        "road": selected_road,
                        "SITE_ID": matrix_data['SITE_ID'],
                        "description": matrix_data["description"],
                        "direction": row["Direction"],
                        "day": row["Day-HR"],
                        "hour": hour,
                    }
                ) if value != "" else ""
                cells.append(
                    {
                        "value": value,
                        "hour": hour,
                        "url": f"{reverse('racp:matrix')}?{query}" if query else "",
                        "color": COLOR_MAP.get(row.get(hour), "#ffffff"),
                    }
                )
            matrix_data["display_rows"].append({**row, "cells": cells})

    return matrices
    

def build_matrix2(frame, road, show_volume="off"):
    """Assemble direction matrices for every description associated with a road."""
    # road_frame = frame.
    road_frame = frame.filter(pl.col("ROAD_Details") == road)
    hours = sorted(road_frame["HOUR"].drop_nulls().unique().to_list())
    descriptions = sorted(road_frame["DESCRIPTION"].drop_nulls().unique().to_list())
    directions = sorted(frame["GAZETTAL_DIRECTION"].drop_nulls().unique().to_list())
    filters = {
        "days": WEEKDAYS + WEEKENDS,
        "hours": [int(hour.split(" to ")[0]) for hour in hours],
        "descriptions": descriptions,
        "directions": directions
    }
    # for description in descriptions:
    #     rows = []
    #     for direction in directions:
    #         rows.extend(build_matrix_group(road_frame, description, direction))
    #     hour_columns = sorted(
    #         {key for row in rows for key in row if key not in {"Direction", "Day-HR"}},
    #         key=lambda label: next(
    #             (index for index, hour in enumerate(road_frame["HOUR"]) if display_hour_label(hour) == label),
    #             100,
    #         ),
    #     )
    #     matrices.append(
    #         {
    #             "description": f"{road}: {description}",
    #             "columns": ["Direction", "Day-HR", *hour_columns],
    #             "rows": rows,
    #         }
    #     )
    #         # print(f"mat = {matrices}")
    return filters


def get_cell_traceability(frame, road, description, direction, day, hour):
    subset = frame.filter(
        (pl.col("ROAD_Details") == road) 
        & (pl.col("DESCRIPTION") == description)
        & (pl.col("GAZETTAL_DIRECTION") == direction)
        & (pl.col("HOUR").map_elements(display_hour_label) == hour)
    )
    
    if subset.is_empty():
        return {
            "source": "No matching source rows; the matrix fallback value is used.",
            "input_values": [],
            "percentile_85": None,
            "lane_value": 1,
        }

    columns = [day] if day in WEEKENDS else WEEKDAYS
    available = [column for column in columns if column in subset.columns]
    values = [
        value
        for column in available
        for value in subset[column].to_list()
        if value is not None
    ]
    if not values:
        return {
            "source": "No source values for this day and hour.",
            "input_values": [],
            "percentile_85": None,
            "lane_value": 0,
        }
    percentile_85 = lane_closure_logic(pl.Series(values))
    lane_value = _lane_count(percentile_85) if percentile_85 else 0
    return {
        "source": f"{os.getenv('SNOWFLAKE_DATABASE', 'roadclosure')} traffic values",
        "input_values": values,
        "percentile_85": percentile_85,
        "lane_value": lane_value
    }


@lru_cache(maxsize=1)
def load_road_geometries(selectedroads=None):
    if not ROAD_SHAPEFILE.is_file():
        return gpd.GeoDataFrame(columns=["ROAD_NAM_1", "LATITUDE", "LONGITUDE"])

    roads = gpd.read_file(ROAD_SHAPEFILE)
    roads = roads.copy()
    if "ROAD_NAM_1" not in roads.columns:
        for candidate in ("ROAD_NAME", "ROAD_NAM", "NAME"):
            if candidate in roads.columns:
                roads = roads.rename(columns={candidate: "ROAD_NAM_1"})
                break
    if roads.empty:
        return roads
    if selectedroads:
        selectedroads = list(selectedroads)
        roads = roads.loc[roads['ROAD_NAM_1'].isin(selectedroads)]

    if "LATITUDE" not in roads.columns or "LONGITUDE" not in roads.columns:
        if roads.crs and roads.crs.is_geographic:
            centroids = (
                roads.to_crs("EPSG:3577")
                .geometry.centroid.to_crs("EPSG:4326")
            )
        else:
            centroids = roads.geometry.centroid
            if roads.crs:
                centroids = centroids.to_crs("EPSG:4326")
        roads["LONGITUDE"] = centroids.x
        roads["LATITUDE"] = centroids.y
    return roads

def get_road_mapper(points_roads, site_id):
    start_point = points_roads.filter(pl.col("SITE_ID") == site_id).select("pt_start").item()
    end_point = points_roads.filter(pl.col("SITE_ID") == site_id).select('pt_end').item()
    site_point = points_roads.filter(pl.col("SITE_ID") == site_id).select('pt_segpoint').item()
    road = points_roads.filter(pl.col("SITE_ID") == site_id).select("road_geo").item()
    start_point = from_wkt(start_point)
    end_point = from_wkt(end_point)
    site_point = from_wkt(site_point)
    road = from_wkt(road)
    tdist_start = float(points_roads.filter(pl.col("SITE_ID") == site_id).select("tdist_start").item())
    tdist_end = float(points_roads.filter(pl.col("SITE_ID") == site_id).select("tdist_end").item())
    tdist_site = points_roads.filter(pl.col("SITE_ID") == site_id).select("tdist_segpoint").item()
    tdist_site = tdist_site if tdist_site else 0
    description = points_roads.filter(pl.col("SITE_ID") == site_id).select("description").item()
    description = description.split(" - ")[1] if " - " in description else description
    return {
        "SITE_ID": site_id,
        "DESCRIPTION": description,
        "TDIST_START": tdist_start,
        "TDIST_END": tdist_end,
        "TDIST_SITE": tdist_site,
        "SITE_TYPE": points_roads.filter(pl.col("SITE_ID") == site_id).select("site_type").item(),
        "ROAD": [x for x in road.coords if x != [np.nan, np.nan]] if road else [],
        "START": {
            "latitude": float(start_point.y),
            "longitude": float(start_point.x),
            "desc": points_roads.filter(pl.col("SITE_ID") == site_id).select("description_start").item()
        },
        "END": {
            "latitude": float(end_point.y),
            "longitude": float(end_point.x),
            "desc": points_roads.filter(pl.col("SITE_ID") == site_id).select("description_end").item()
        },
        "SITE":{
            "latitude": float(site_point.y) if site_point else None,
            "longitude": float(site_point.x) if site_point else None,
            "desc": points_roads.filter(pl.col("SITE_ID") == site_id).select("description_segpoint").item()
        }
    }
        

def build_map_points(frame, region=None):
    points_roads = pl.DataFrame()
    if POINT_ROAD_MAPPER.is_file():
        points_roads = pl.read_csv(POINT_ROAD_MAPPER)

    traffic = get_road_data(frame, region)
    roads = load_road_geometries()
    if roads.empty or "ROAD_NAM_1" not in roads.columns:
        return []

    weekday_columns = [column for column in WEEKDAYS if column in traffic.columns]
    if not weekday_columns or not {"SAT", "SUN"}.issubset(traffic.columns):
        return []
    traffic = traffic.clone()
    # traffic["_weekday_average"] = traffic[weekday_columns].mean()
    traffic = traffic.with_columns(pl.mean_horizontal(weekday_columns).alias("_weekday_average"))
    # print(traffic.iloc[0])
    group_columns = ["ROAD_NAME", "ROAD_SECTION_ID"]
    for optional_column in ("SITE_ID", "DESCRIPTION", "TDIST_START", "TDIST_END"):
        if optional_column in traffic.columns and optional_column not in group_columns:
            group_columns.append(optional_column)
    averages = traffic.group_by(group_columns).agg(
        pl.mean_horizontal(weekday_columns).mean().alias("Weekdays"),
        pl.col("SAT").mean().alias("Saturday"),
        pl.col("SUN").mean().alias("Sunday")
    )
    averages = averages.to_pandas()
    roads = roads.merge(averages, on="SITE_ID", how="right")
    roads = roads.drop_duplicates("DESC")
    points = []
    for _, row in roads.dropna(subset=["LATITUDE", "LONGITUDE"]).iterrows():
        site_id = row['SITE_ID']
        road_details = get_road_mapper(points_roads, site_id)
        query = urlencode(
            {
                "road": f"{row['ROAD_SECTION_ID']}: {row['ROAD_NAM_1']}"
            }
        )
        points.append(
            {
                "road": f"{row['ROAD_SECTION_ID']}: {row['ROAD_NAM_1']}",
                "latitude": float(row["LATITUDE"]),
                "rsect_id": f"{row['ROAD_SECTION_ID']}",
                "longitude": float(row["LONGITUDE"]),
                "weekdays": round(float(row["Weekdays"]), 2),
                "saturday": round(float(row["Saturday"]), 2),
                "sunday": round(float(row["Sunday"]), 2),
                "url": f"{reverse('racp:matrix')}?{query}" if query else "",
                "mapper": road_details
            }
        )

    # for _, row in points_ref.loc[points_ref['PointType'] == "Site"].iterrows():
    # for _, row in roads.dropna(subset=["LATITUDE", "LONGITUDE"]).drop_duplicates("ROAD_NAM_1").iterrows():
        # road_name = row['ROAD_NAM_1']
        # lat = row['']

        # query = urlencode(
        #     {
        #         "road": f"{row['ROAD_SECTION_ID']}: {row['ROAD_NAM_1']}"
        #     }
        # )
        # points.append(
        #     {
        #         "road": f"{row['ROAD_SECTION_ID']}: {row['ROAD_NAM_1']}",
        #         "latitude": float(row["LATITUDE"]),
        #         "longitude": float(row["LONGITUDE"]),
        #         "weekdays": round(float(row["Weekdays"]), 2),
        #         "saturday": round(float(row["Saturday"]), 2),
        #         "sunday": round(float(row["Sunday"]), 2),
        #         "url": f"{reverse('racp:matrix')}?{query}" if query else "",
        #     }
        # )

    return points

def parse_lanes(value):
    """Parse a lane count from a string or numeric value."""
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(str(int(value)).strip())
    except (ValueError, TypeError):
        return None

    if number.is_integer():
        return int(number)
    return None

class RoadMarker(Flowable):
    def __init__(self, road_id, road_name):
        super().__init__()
        self.road_id = road_id
        self.road_name = road_name
        
    def wrap(self, availWidth, availHeight):
        return (0, 0)

    def draw(self):
        self.canv._road_header = (self.road_id, self.road_name)

def draw_header_footer(canvas, doc):
    canvas.saveState()
    ## Header
    top_y = PAGE_H - MARGIN + 6
    canvas.setFillColor(colors.black)
    canvas.setFont("Helvetica-Bold", 10)
    canvas.drawString(MARGIN, top_y - 10, f"No of lanes to keep open")
    box_w, box_h = 30, 14
    x = MARGIN + 125
    for level in range(1, 5):
        color = colors.HexColor(COLOR_MAP.get(level, "#ffffff"))
        canvas.setFillColor(color)
        canvas.setStrokeColor(colors.HexColor("#dfe3e8"))
        canvas.rect(x, top_y - 14, box_w, box_h, fill=1, stroke=1)
        canvas.setFillColor(colors.white if level == 4 else colors.black)
        canvas.setFont("Helvetica-Bold", 10)
        canvas.drawCentredString(x + box_w / 2, top_y - 10, str(level))
        x += box_w

    road_id, road_name = getattr(canvas, "_road_header", ("", ""))
    canvas.setFillColor(colors.black)
    canvas.setFont("Helvetica-Bold", 12)
    canvas.drawRightString(PAGE_W - MARGIN, top_y - 10, f"ID: {road_id} Road: {road_name}".strip())

    canvas.setStrokeColor(colors.HexColor("#1f3f5f"))
    canvas.setLineWidth(1)
    canvas.line(MARGIN, top_y - 20, PAGE_W - MARGIN, top_y - 20)

    ## Footer
    footer_style = ParagraphStyle(name="FooterNotes", fontName="Helvetica", fontSize=6.5, leading=8, textColor=colors.HexColor("#303844"), alignment=TA_LEFT, spaceAfter=0)
    note = Paragraph(FOOTER_NOTES, footer_style)
    available_width = ( PAGE_W - 2 * MARGIN)

    note_w, note_h = note.wrap(available_width, FOOTER_H - 20)

    note_top = (MARGIN + FOOTER_H - 10)
    canvas.setStrokeColor(colors.HexColor("#dfe3e8"))
    canvas.setLineWidth(0.5)
    canvas.line(MARGIN, note_top, PAGE_W - MARGIN, note_top)

    note_y = (note_top - note_h - 5)
    note.drawOn(canvas, MARGIN, note_y)

    canvas.setFillColor(colors.black)
    canvas.setFont("Helvetica", 8)
    canvas.drawCentredString(PAGE_W / 2, MARGIN - 4, f"Page {canvas.getPageNumber()}")

    canvas.restoreState()

def create_matrix_pdf(matrices, road=None):
    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=landscape(letter),
        leftMargin=24,
        rightMargin=24,
        topMargin=30,
        bottomMargin=30,
        title="Road closure access matrix",
    )
    styles = getSampleStyleSheet()
    dirs = {"AGAINST GAZETTAL": "WB", "GAZETTAL": "EB"}
    content = [Paragraph("General Access Times", styles["Title"]), Spacer(1, 12)]
    for matrix in matrices:
        content.append(Paragraph(f"{road or 'All roads'} - {matrix['description']}", styles["Heading2"]))
        table_data = [matrix["columns"]]
        table_data.extend([[dirs[row.get(column, "")] if row.get(column, "") in dirs.keys() else row.get(column, "") for column in matrix["columns"]] for row in matrix["rows"]])
        table_width = landscape(letter)[0] - 48
        column_width = table_width / max(len(matrix["columns"]), 1)
        table = Table(
            table_data,
            repeatRows=1,
            colWidths=[column_width] * len(matrix["columns"]),
        )
        style_commands = [
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1f3f5f")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#dfe3e8")),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("FONTSIZE", (0, 0), (-1, -1), 7),
        ]

        for r, row in enumerate(table_data[1:], start=1):
            for c, cell in enumerate(row):
                level = parse_lanes(cell)
                if level is None:
                    continue
                bg = colors.HexColor(COLOR_MAP.get(level, "#ffffff"))
                style_commands.append(("BACKGROUND", (c, r), (c, r), bg))
                if level == 4:
                    style_commands.append(("TEXTCOLOR", (c, r), (c, r), colors.white))
        table.setStyle(TableStyle(style_commands))
        content.extend((table, Spacer(1, 14)))
    document.build(content)
    buffer.seek(0)
    return buffer

def dataframe_to_pdf(dataframe, road=None):
    """
    Convert a pandas DataFrame to a PDF in memory.
    Returns BytesIO object containing PDF data.
    """
    buffer = BytesIO()

    document = BaseDocTemplate(
        buffer,
        pagesize=landscape(letter),
        leftMargin=MARGIN,
        rightMargin=MARGIN,
        topMargin=MARGIN,
        bottomMargin=MARGIN,
        title="DataFrame Export",
    )

    frame_width = PAGE_W - 2 * MARGIN
    frame = Frame(
        MARGIN,
        MARGIN + FOOTER_H,
        frame_width,
        PAGE_H - 2 * MARGIN - HEADER_H - FOOTER_H,
        id="main",
        leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0
    )

    document.addPageTemplates([PageTemplate(id="main", frames=[frame], onPageEnd=draw_header_footer)])

    styles = getSampleStyleSheet()

    def road_info(matrix):
        return (
            matrix.get("road_id", ""),
            matrix.get("road_name", road or "All roads"),
        )

    content = []
    if dataframe:
        content.append(RoadMarker(*road_info(dataframe[0])))

    content.extend([Paragraph("Road Closure Access Matrix", styles["Title"]), Spacer(1, 12)])
    dirs = {"AGAINST GAZETTAL": "WB", "GAZETTAL": "EB"}
    prev_road = None
    matrices_page = 0
    for idx, mat in enumerate(dataframe):
        road_id, road_name = road_info(mat)
        current_road = (road_id, road_name)

        road_change = (prev_road is not None and current_road != prev_road)

        page_isfull = (matrices_page >= 2)

        if road_change or page_isfull:
            content.append(PageBreak())
            content.append(RoadMarker(road_id, road_name))
            matrices_page = 0
        elif idx == 0:
            pass
        prev_road = current_road

        content.append(Paragraph(f"{road_name} - {mat.get('description', '')}", styles["Heading2"]))
        # table_data = [mat.get("columns", [])] + mat.get("rows", [])
        table_data = [mat.get("columns", [])]
        table_data.extend([[dirs[row.get(column, "")] if row.get(column, "") in dirs.keys() else row.get(column, "") for column in mat["columns"]] for row in mat["rows"]])
        # table_width = landscape(letter)[0] - 2 * MARGIN
        table_width = landscape(letter)[0] - 48
        column_width = table_width / max(len(mat.get("columns", [])), 1)
        table = Table(
            table_data,
            repeatRows=1,
            colWidths=[column_width] * len(mat.get("columns")),
        )
        style_commands = [
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1f3f5f")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#dfe3e8")),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("FONTSIZE", (0, 0), (-1, -1), 7),
        ]

        for r, row in enumerate(table_data[1:], start=1):
            for c, cell in enumerate(row):
                level = parse_lanes(cell)
                if level is None:
                    continue
                bg = colors.HexColor(COLOR_MAP.get(level, "#ffffff"))
                style_commands.append(("BACKGROUND", (c, r), (c, r), bg))
                if level == 4:
                    style_commands.append(("TEXTCOLOR", (c, r), (c, r), colors.white))
        table.setStyle(TableStyle(style_commands))
        content.extend((table, Spacer(1, 14)))

        matrices_page += 1

    document.build(content)
    buffer.seek(0)
    return buffer
