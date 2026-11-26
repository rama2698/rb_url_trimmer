from django.shortcuts import render
from django.urls import reverse
from django.test import Client

def homepage(request):
    return render(request, 'base.html')