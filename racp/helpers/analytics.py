import json

from django.http import HttpResponse
from django.shortcuts import render

from .common import page_context
from ..services import (
    build_matrix,
    build_matrix2,
    edify_matrices,
    create_matrix_pdf,
    dataframe_to_pdf,
    get_road_data,
    get_road_names,
    build_map_points,
)


def pdf_view(request):
    context = page_context(request)
    selected_road = request.GET.get("road", "")
    show_vol = request.GET.get("show-export-volume", "")
    if selected_road not in context["roads"] and context["roads"]:
        selected_road = context["roads"][0]
    roads_geo = context["roads_geo"]
    selected_road_geo = roads_geo.loc[roads_geo['ROAD_NAM_1'] == selected_road.split(": ")[1]]
    matrices = build_matrix(context["frame"], selected_road, selected_road_geo, show_vol) if selected_road else []
    # matrices = build_matrix2(context["frame"])
    matrices = edify_matrices(context, selected_road, matrices)
    map_points = build_map_points(context["frame"], context["region"] or None)
    context.update({
        "selected_road": selected_road,
        "matrices": matrices,
        "map_points": map_points,
        "map_points_json": json.dumps(map_points),
        "roads_json": context["roads_geo"].to_json(),
    })
    return render(request, "racp/analytics.html", context)

def pdf_download(request):
    context = page_context(request)
    selected_road = request.GET.get("road", "")
    # if ":" in selected_road:
    #     selected_road = selected_road.split(": ")[1]
    roadall = request.GET.get("roadall", "")
    # show_vol = request.GET.get("show-export-volume", "")
    show_vol = (request.GET.get("show-export-volume") == "1")
    if selected_road not in context["roads"]:
        selected_road = ""
    frame = get_road_data(context["frame"], context["region"] or None)
    roads = [selected_road] if selected_road else get_road_names(frame)
    
    roads_geo = context["roads_geo"]
    road_geos = [roads_geo.loc[roads_geo['ROAD_NAM_1'] == road.split(": ")[1]] for road in roads]
    # roads = [new_road.split(": ")[1] for new_road in roads if ":" in new_road else new_road]
    matrices = [matrix_data for road, geo in zip(roads, road_geos) for matrix_data in build_matrix(frame, road, geo, show_vol)]
    if selected_road:
        pdf = create_matrix_pdf(matrices, selected_road or None)
    elif roadall:
        pdf = dataframe_to_pdf(matrices, roadall or None)
    response = HttpResponse(pdf.getvalue(), content_type="application/pdf")
    response["Content-Disposition"] = 'attachment; filename="road-closure-matrix.pdf"'
    return response
