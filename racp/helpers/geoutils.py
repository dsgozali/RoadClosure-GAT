
import itertools
from operator import itemgetter
import pandas as pd
import numpy as np
from scipy.spatial import cKDTree
from shapely.geometry import Point, LineString, MultiLineString
from shapely.ops import linemerge, unary_union, substring
 
def _nearest_line_match(point, roads_sindex, roads_gdf):
    """
    Find the actual nearest road geometry using the spatial index,
    then return the matched road row, snapped point, and distance.
    """
    nearest_result = roads_sindex.nearest(
        point,
        return_all=False,
        return_distance=True,
    ) 
    indices, distances = nearest_result
 
    # GeoPandas returns a 2 x N array for nearest index pairs:
    # row 0 = input geometry index; row 1 = tree geometry index.
    road_position = int(indices[1][0])
    snap_distance = float(distances[0])
 
    road_row = roads_gdf.iloc[road_position]
    road_geometry = road_row.geometry
 
    distance_along_line = road_geometry.project(point)
    snapped_point = road_geometry.interpolate(distance_along_line)
 
    return {
        "road_position": road_position,
        "road_row": road_row,
        "road_geometry": road_geometry,
        "snapped_point": snapped_point,
        "snap_distance": snap_distance,
        "distance_along_line": distance_along_line,
    }
 
 
def _extract_same_line_section(road_line, snapped_start, snapped_end):
    """
    Extract the portion of a single LineString between two snapped points.
    """
    start_measure = road_line.project(snapped_start)
    end_measure = road_line.project(snapped_end)
 
    section = substring(
        road_line,
        min(start_measure, end_measure),
        max(start_measure, end_measure),
    )
 
    if start_measure > end_measure and isinstance(section, LineString):
        section = LineString(list(section.coords)[::-1])
 
    return section

def ckdnearest(gdfA, gdfB, gdfB_cols=['street', 'road_name', 'carrway', 'shape_Leng', 'ROAD_NAM_1', 'DESC', 'SITE_ID']):
    A = gdfA.reset_index(drop=True).copy()
    B = gdfB.reset_index(drop=True).copy()
    A = np.concatenate(
        [np.array(geom.coords) for geom in gdfA.geometry.to_list()])
    B = [np.array(geom.coords) for geom in gdfB.geometry.to_list()]
    B_ix = tuple(itertools.chain.from_iterable(
        [itertools.repeat(i, x) for i, x in enumerate(list(map(len, B)))]))
    B = np.concatenate(B)
    ckd_tree = cKDTree(B)
    dist, idx = ckd_tree.query(A, k=1)
    idx = itemgetter(*idx)(B_ix)
    gdf = pd.concat(
        [gdfA, gdfB.loc[idx, gdfB_cols].reset_index(drop=True),
         pd.Series(dist, name='dist')], axis=1)
    return gdf

def render_geo(df, roads):
    start_pt = df['pt_start']
    end_pt = df['pt_end']
    site_pt = df['pt_segpoint']
    rsect_id = df['rsect_id_segpoint']
    road_gdf = roads.loc[roads['street'] == rsect_id]
    if road_gdf is not None: 
        road = unary_union(road_gdf.geometry.to_list())
        road = road if len(road_gdf) < 2 else linemerge(road)
        if road.geom_type == "LineString":
            start_d = road.project(start_pt)
            end_d = road.project(end_pt)
            # print(f"Dist = {start_d}{end_d}\n{road.interpolate(end_d)}")
            df['pt_start_inter'] = road.interpolate(start_d)
            df['pt_end_inter'] = road.interpolate(end_d)

            site_d = road.project(site_pt)
            df['pt_segpoint_inter'] = road.interpolate(site_d)

            section = substring(road, start_d, end_d)
            df['road_geo'] = section
        else: # IF MULTILINESTRING.
            df['pt_start_inter'] = None
            df['pt_end_inter'] = None
            df['pt_segpoint_inter'] = None
            df['road_geo'] = None
    return df

    # road_name = df['']


def match_road(df, roads):
    start_pt = df['pt_start']
    end_pt = df['pt_end']
    site_pt = df['pt_segpoint']
    rsect_id = df['rsect_id_segpoint']
    road_gdf = roads.loc[roads['street'] == rsect_id].reset_index()
    if 'index' in road_gdf.columns:
        road_gdf.drop(['index'], axis=1, inplace=True)
    roads_sindex = road_gdf.sindex
    if len(road_gdf) > 0: 
        start_pt_inter = _nearest_line_match(start_pt, roads_sindex, road_gdf)
        end_pt_inter = _nearest_line_match(end_pt, roads_sindex, road_gdf)
        site_pt_inter = _nearest_line_match(site_pt, roads_sindex, road_gdf)

        df['pt_start_inter'] = start_pt_inter['snapped_point']
        df['pt_end_inter'] = end_pt_inter['snapped_point']
        df['pt_segpoint_inter'] = site_pt_inter['snapped_point']

        start_pos = start_pt_inter['road_position']
        end_pos = end_pt_inter['road_position']
        site_pos = site_pt_inter['road_position']

        same_road = (start_pos == end_pos == site_pos)

        if same_road:
            road_details = road_gdf.iloc[start_pos]
            road_geo = road_details.geometry

            df['street'] = road_gdf.iloc[start_pos]['street']
            df['road_name'] = road_gdf.iloc[start_pos]['road_name']
            df['carrway'] = road_gdf.iloc[start_pos]['carrway']
            df['shape_Leng'] = road_gdf.iloc[start_pos]['shape_Leng']
            df['ROAD_NAM_1'] = road_gdf.iloc[start_pos]['ROAD_NAM_1']
            df['DESC'] = road_gdf.iloc[start_pos]['DESC'] 

            if isinstance(road_geo, MultiLineString):
                merged = linemerge(road_geo)
            else:
                merged = road_geo

            if not isinstance(merged, LineString):
                section = None
            else:
                section = _extract_same_line_section(merged, start_pt_inter['snapped_point'], end_pt_inter['snapped_point'])

                site_section_dist = section.distance(site_pt_inter['snapped_point'])
                df['road_geo'] = section
                df['site_distance'] = site_section_dist
        else: ##located in different road gdf
            selected_pos = site_pos
            site_road = road_gdf.iloc[selected_pos]
            df['street'] = site_road['street']
            df['road_name'] = site_road['road_name']
            df['carrway'] = site_road['carrway']
            df['shape_Leng'] = site_road['shape_Leng']
            df['ROAD_NAM_1'] = site_road['ROAD_NAM_1']
            df['DESC'] = site_road['DESC'] 

            section = site_road.geometry
            site_section_dist = section.distance(site_pt_inter['snapped_point'])

            df['road_geo'] = section
            df['site_distance'] = site_section_dist

    return df


