<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\UrlMapping;
use App\Services\AnalyticsService;
use Illuminate\Support\Carbon;
use Illuminate\View\View;

class AdminController extends Controller
{
    public function __construct(
        private AnalyticsService $analyticsService
    ) {}

    public function index(): View
    {
        $mappings = UrlMapping::orderBy('created_at', 'desc')->get();

        $mappings = $mappings->map(function ($mapping) {
            $redisHits = $this->analyticsService->getHitCount('/check/'.$mapping->slug);
            $mapping->total_hits = ($mapping->hit_count ?? 0) + $redisHits;

            $weeks = max(1, (int) ceil(abs(Carbon::now()->diffInDays($mapping->created_at)) / 7));
            $mapping->hits_per_week = round($mapping->total_hits / $weeks, 3);

            return $mapping;
        });

        return view('admin-index', [
            'mappings' => $mappings,
        ]);
    }
}
