package com.zukunftai.evidyalaya.model;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class StudentResponse {

    private Long id;

    private String fullName;

    private String email;

    private String countryCode;

    private String phoneNumber;

    private boolean accountEnabled;

    private boolean accountLocked;

    private boolean emailVerified;

    private String profileImageUrl;
}