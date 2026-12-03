from concurrent.futures import ThreadPoolExecutor

from conftest import TEST_PASSWORD, make_application


MANAGE = "/api/interviews/manage"
BOARD = "/api/interviews/board"


def test_interview_queue_coordinates_groups_and_hides_personal_information(default_client):
    client, _ = default_client
    assert client.get(MANAGE).status_code == 401
    assert client.put(f"{MANAGE}/groups/1").status_code == 401
    assert client.get(BOARD).json() == []

    for student_id in ("202600000101", "202600000102", "202600000103"):
        assert client.post("/api/membership-applications", json=make_application(student_id)).status_code == 201
    assert client.post("/api/recruitment-officers/login", json={
        "username": "officer", "password": TEST_PASSWORD,
    }).status_code == 200
    applications = client.get("/api/membership-applications").json()["membership_applications"]
    first, second, third = sorted(item["id"] for item in applications)

    def check_in(group, application):
        response = client.post(f"{MANAGE}/groups/{group}/check-in", json={"application_id": application})
        assert response.status_code == 200
        return response.json()["number"]

    def call(group, number):
        return client.post(f"{MANAGE}/groups/{group}/call", json={"number": number}).status_code

    for group in (1, 2):
        assert client.put(f"{MANAGE}/groups/{group}").status_code == 200
    first_numbers = {group: check_in(group, first) for group in (1, 2)}
    assert check_in(1, first) == first_numbers[1]
    next_numbers = {group: check_in(group, second) for group in (1, 2)}

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda group: call(group, first_numbers[group]), (1, 2)))
    assert sorted(results) == [200, 409]
    active = results.index(200) + 1
    other = 3 - active
    assert call(active, next_numbers[active]) == 409
    assert call(other, next_numbers[other]) == 200
    projection = client.get(BOARD, headers={"cookie": ""})
    assert projection.headers["cache-control"] == "no-store"
    assert projection.json() == sorted([
        {"group_number": active, "number": first_numbers[active]},
        {"group_number": other, "number": next_numbers[other]},
    ], key=lambda item: item["group_number"])

    first_url = f"{MANAGE}/entries/{first_numbers[active]}"
    assert client.post(f"{first_url}/requeue").status_code == 409
    assert client.post(f"{first_url}/pass").status_code == 200
    third_number = check_in(active, third)
    assert client.post(f"{first_url}/requeue").status_code == 200
    assert call(active, first_numbers[active]) == 409
    assert call(active, third_number) == 200
    assert client.post(f"{MANAGE}/entries/{third_number}/complete").status_code == 200
    assert call(active, first_numbers[active]) == 200
