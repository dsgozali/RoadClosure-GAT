import json
from urllib.parse import urlencode

from django.shortcuts import render
from django.urls import reverse

from .common import page_context
from ..constants import COLOR_MAP, LEGEND_TEXT
from ..services import sort_time_labels, build_matrix, edify_matrices, get_cell_traceability, build_map_points


def matrix(request):
    context = page_context(request)
    roads = context["roads"]
    roads_geo = context["roads_geo"]
    selected_road = request.GET.get("road", "")
    selected_view = request.GET.get("show-volume", False)
    if selected_road not in roads and roads:
        selected_road = roads[-1]
    selected_road_geo = roads_geo.loc[roads_geo['ROAD_NAM_1'] == selected_road.split(": ")[1]]
    # print(f"unique geo = {selected_road_geo['LATITUDE'].unique()}")
    matrices = build_matrix(context["frame"], selected_road, selected_road_geo, selected_view) if selected_road else ""
    matrices = edify_matrices(context, selected_road, matrices)

    selected_trace = None
    selection = {
        key: request.GET.get(key, "")
        for key in ("description", "direction", "day", "hour")
    }
    if all(selection.values()) and selected_road:
        details = get_cell_traceability(
            context["frame"],
            selected_road,
            selection["description"],
            selection["direction"],
            selection["day"],
            selection["hour"],
        )
        matrix_data = next(
            (item for item in matrices if item["description"] == selection["description"]),
            None,
        )
        selected_row = next(
            (
                row
                for row in matrix_data["rows"]
                if row["Direction"] == selection["direction"]
                and row["Day-HR"] == selection["day"]
            ),
            {},
        ) if matrix_data else {}
        selected_trace = {
            "road": selected_road,
            "display_value": selected_row.get(selection["hour"], details["lane_value"]),
            **selection,
            **details,
        }

    map_points = build_map_points(context["frame"], context["region"] or None)
    context.update(
        {
            "matrices": matrices,
            "selected_road": selected_road,
            "map_points": map_points,
            "map_points_json": json.dumps(map_points),
            "roads_json": context["roads_geo"].to_json(),
            "selected_trace": selected_trace,
            "color_map": COLOR_MAP,
            "legend_text": LEGEND_TEXT,
            "matrix_url": reverse("racp:matrix"),
            "show_vol": selected_view
        }
    )
    return render(request, "racp/matrix.html", context)
