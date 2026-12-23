package com.zukunftai.evidyalaya.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AttendanceDashboardResponse {

    private Double overallPercentage;

    private Double todayPercentage;

    private Double periodPercentage;

    private String period;

    private String periodLabel;

    private LocalDate periodStartDate;

    private LocalDate periodEndDate;

    private List<AttendanceChartPoint> chart;
}