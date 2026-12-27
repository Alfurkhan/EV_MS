package com.zukunftai.evidyalaya.controller;

import com.zukunftai.evidyalaya.model.*;
import com.zukunftai.evidyalaya.service.UserService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import com.zukunftai.evidyalaya.database.User;
import com.zukunftai.evidyalaya.database.Timetable;
import com.zukunftai.evidyalaya.database.TimetableStatus;
import com.zukunftai.evidyalaya.repository.UserRepository;
import com.zukunftai.evidyalaya.repository.AcademicYearRepository;
import com.zukunftai.evidyalaya.repository.StudentEnrollmentRepository;
import com.zukunftai.evidyalaya.repository.TimetableRepository;
import com.zukunftai.evidyalaya.service.impl.ProfileImageStorageService;
import com.zukunftai.evidyalaya.service.impl.ProfileImageStorageService.StoredImage;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.concurrent.TimeUnit;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import java.util.List;

import jakarta.validation.Valid;

@Slf4j
@RestController
@RequestMapping(path = "/user")
@Validated
public class UserController {

    private final UserService userService;
    private final UserRepository userRepository;
    private final ProfileImageStorageService profileImageStorageService;
    private final AcademicYearRepository academicYearRepository;
    private final StudentEnrollmentRepository studentEnrollmentRepository;
    private final TimetableRepository timetableRepository;

    @Autowired
    AuthenticationManager authenticationManager;

    @Autowired
    public UserController(UserService userService, UserRepository userRepository,
                          ProfileImageStorageService profileImageStorageService,
                          AcademicYearRepository academicYearRepository,
                          StudentEnrollmentRepository studentEnrollmentRepository,
                          TimetableRepository timetableRepository) {
        this.userService = userService;
        this.userRepository = userRepository;
        this.profileImageStorageService = profileImageStorageService;
        this.academicYearRepository = academicYearRepository;
        this.studentEnrollmentRepository = studentEnrollmentRepository;
        this.timetableRepository = timetableRepository;
    }

    @GetMapping(path = "/{userId}/profile/photo", produces = { MediaType.IMAGE_JPEG_VALUE, MediaType.IMAGE_PNG_VALUE, "image/webp" })
    @PreAuthorize("hasAnyRole('ADMIN','FACULTY')")
    public ResponseEntity<Resource> getUserProfilePhoto(@PathVariable Long userId) {
        User requester = userService.getPrincipal();
        User target = userRepository.findById(userId)
                .filter(user -> !user.isAccountDeleted())
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(HttpStatus.NOT_FOUND, "User not found."));

        boolean requesterIsAdmin = requester.getRoles().stream()
                .anyMatch(role -> role.getName().name().equals("ROLE_ADMIN"));
        if (!requesterIsAdmin) {
            boolean targetIsStudent = target.getRoles().stream()
                    .anyMatch(role -> role.getName().name().equals("ROLE_STUDENT"));
            if (!targetIsStudent) {
                throw new org.springframework.web.server.ResponseStatusException(HttpStatus.FORBIDDEN, "You can only view profile pictures of your assigned students.");
            }

            var activeYear = academicYearRepository.findByActiveTrue()
                    .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(HttpStatus.NOT_FOUND, "Active academic year not found."));
            var authorizedGradeIds = timetableRepository
                    .findByFacultyAndStatusAndActiveTrue(requester, TimetableStatus.APPROVED)
                    .stream()
                    .filter(timetable -> timetable.getAcademicYear() != null
                            && activeYear.getId().equals(timetable.getAcademicYear().getId()))
                    .filter(timetable -> timetable.getGrade() != null && timetable.getGrade().isActive())
                    .filter(timetable -> timetable.getSection() != null && timetable.getSection().isActive())
                    .map(Timetable::getGrade)
                    .map(grade -> grade.getId())
                    .collect(java.util.stream.Collectors.toSet());

            boolean isAssignedStudent = !authorizedGradeIds.isEmpty()
                    && studentEnrollmentRepository.findByStudentAndActiveTrue(target).stream()
                    .anyMatch(enrollment -> enrollment.getAcademicYear() != null
                            && activeYear.getId().equals(enrollment.getAcademicYear().getId())
                            && enrollment.getGrade() != null
                            && authorizedGradeIds.contains(enrollment.getGrade().getId()));
            if (!isAssignedStudent) {
                throw new org.springframework.web.server.ResponseStatusException(HttpStatus.FORBIDDEN, "You are not authorized to view this student's profile picture.");
            }
        }

        String path = target.getProfileImagePath();
        if (path == null || path.isBlank()) return ResponseEntity.notFound().build();
        var file = profileImageStorageService.resolve(path);
        String contentType = path.toLowerCase().endsWith(".png") ? "image/png"
                : path.toLowerCase().endsWith(".webp") ? "image/webp" : "image/jpeg";
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(contentType))
                .cacheControl(CacheControl.noCache().mustRevalidate())
                .header("X-Content-Type-Options", "nosniff")
                .body(new FileSystemResource(file));
    }

    @GetMapping("/profile")
    public ResponseEntity<UserResponse> profile() {

        User user = userService.getPrincipal();

        String role = user.getRoles()
                .stream()
                .findFirst()
                .map(roleEntity -> roleEntity.getName().name())
                .orElse(null);

        UserResponse response = UserResponse.builder()
                .id(user.getId())
                .username(user.getUsername())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .countryCode(user.getCountryCode())
                .phoneNumber(user.getPhoneNumber())
                .registeredSource(
                        user.getRegisteredSource() != null
                                ? user.getRegisteredSource().name()
                                : null
                )
                .accountEnabled(user.isAccountEnabled())
                .accountLocked(user.isAccountLocked())
                .createdAt(user.getCreatedAt())
                .updatedAt(user.getUpdatedAt())
                .lastLoginAt(user.getLastLoginAt())
                .emailVerified(user.isEmailVerified())
                .termPolicyViewed(user.isTermPolicyViewed())
                .role(role)
                .profileImageUrl(user.getProfileImagePath() == null ? null : "/user/profile/photo")
                .profileBannerUrl(user.getProfileBannerPath() == null ? null : "/user/profile/banner")
                .build();

        return ResponseEntity.ok(response);
    }

    @PutMapping("/profile")
    public ResponseEntity<UserResponse> updateProfile(
            @RequestBody UpdateProfileRequest request) {

        return ResponseEntity.ok(
                userService.updateProfile(request)
        );

    }

    @GetMapping(path = "/profile/photo", produces = { MediaType.IMAGE_JPEG_VALUE, MediaType.IMAGE_PNG_VALUE, "image/webp" })
    public ResponseEntity<Resource> getProfilePhoto() {
        User user = userService.getPrincipal();
        if (user.getProfileImagePath() == null || user.getProfileImagePath().isBlank()) {
            return ResponseEntity.notFound().build();
        }
        String path = user.getProfileImagePath();
        var file = profileImageStorageService.resolve(path);
        String contentType = path.toLowerCase().endsWith(".png") ? "image/png"
                : path.toLowerCase().endsWith(".webp") ? "image/webp" : "image/jpeg";
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(contentType))
                .cacheControl(CacheControl.noCache().mustRevalidate())
                .header("X-Content-Type-Options", "nosniff")
                .body(new FileSystemResource(file));
    }

    @GetMapping(path = "/profile/photo/source", produces = { MediaType.IMAGE_JPEG_VALUE, MediaType.IMAGE_PNG_VALUE, "image/webp" })
    public ResponseEntity<Resource> getProfilePhotoSource() {
        User user = userService.getPrincipal();
        String path = user.getProfileImageSourcePath() != null ? user.getProfileImageSourcePath() : user.getProfileImagePath();
        if (path == null || path.isBlank()) return ResponseEntity.notFound().build();
        var file = profileImageStorageService.resolve(path);
        String contentType = path.toLowerCase().endsWith(".png") ? "image/png" : path.toLowerCase().endsWith(".webp") ? "image/webp" : "image/jpeg";
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(contentType)).cacheControl(CacheControl.noCache().mustRevalidate()).header("X-Content-Type-Options", "nosniff").body(new FileSystemResource(file));
    }

    @PostMapping(path = "/profile/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public ResponseEntity<UserResponse> uploadProfilePhoto(
            @RequestPart("file") MultipartFile file,
            @RequestPart(value = "sourceFile", required = false) MultipartFile sourceFile) {
        User user = userService.getPrincipal();
        StoredImage stored = profileImageStorageService.store(file);
        StoredImage original;
        try {
            original = sourceFile != null && !sourceFile.isEmpty() ? profileImageStorageService.store(sourceFile) : null;
        } catch (RuntimeException exception) {
            profileImageStorageService.deleteOnRollback(stored.storedName());
            throw exception;
        }
        String previousPath = user.getProfileImagePath();
        String previousSourcePath = user.getProfileImageSourcePath();
        try {
            user.setProfileImagePath(stored.storedName());
            user.setProfileImageSourcePath(original == null ? null : original.storedName());
            user.setUpdatedAt(Instant.now());
            userRepository.save(user);
            profileImageStorageService.deleteAfterCommit(previousPath);
            profileImageStorageService.deleteAfterCommit(previousSourcePath);
            profileImageStorageService.deleteOnRollback(stored.storedName());
            if (original != null) profileImageStorageService.deleteOnRollback(original.storedName());
            return ResponseEntity.ok(userService.getCurrentUserProfile());
        } catch (RuntimeException exception) {
            profileImageStorageService.deleteOnRollback(stored.storedName());
            if (original != null) profileImageStorageService.deleteOnRollback(original.storedName());
            throw exception;
        }
    }

    @DeleteMapping("/profile/photo")
    @Transactional
    public ResponseEntity<Void> removeProfilePhoto() {
        User user = userService.getPrincipal();
        String previousPath = user.getProfileImagePath();
        String previousSourcePath = user.getProfileImageSourcePath();
        user.setProfileImagePath(null);
        user.setProfileImageSourcePath(null);
        user.setUpdatedAt(Instant.now());
        userRepository.save(user);
        profileImageStorageService.deleteAfterCommit(previousPath);
        profileImageStorageService.deleteAfterCommit(previousSourcePath);
        return ResponseEntity.noContent().build();
    }


    @GetMapping(path = "/profile/banner", produces = { MediaType.IMAGE_JPEG_VALUE, MediaType.IMAGE_PNG_VALUE, "image/webp" })
    public ResponseEntity<Resource> getProfileBanner() {
        User user = userService.getPrincipal();
        if (user.getProfileBannerPath() == null || user.getProfileBannerPath().isBlank()) {
            return ResponseEntity.notFound().build();
        }
        String path = user.getProfileBannerPath();
        var file = profileImageStorageService.resolve(path);
        String contentType = path.toLowerCase().endsWith(".png") ? "image/png"
                : path.toLowerCase().endsWith(".webp") ? "image/webp" : "image/jpeg";
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(contentType))
                .cacheControl(CacheControl.noCache().mustRevalidate())
                .header("X-Content-Type-Options", "nosniff")
                .body(new FileSystemResource(file));
    }

    @GetMapping(path = "/profile/banner/source", produces = { MediaType.IMAGE_JPEG_VALUE, MediaType.IMAGE_PNG_VALUE, "image/webp" })
    public ResponseEntity<Resource> getProfileBannerSource() {
        User user = userService.getPrincipal();
        String path = user.getProfileBannerSourcePath() != null ? user.getProfileBannerSourcePath() : user.getProfileBannerPath();
        if (path == null || path.isBlank()) return ResponseEntity.notFound().build();
        var file = profileImageStorageService.resolve(path);
        String contentType = path.toLowerCase().endsWith(".png") ? "image/png" : path.toLowerCase().endsWith(".webp") ? "image/webp" : "image/jpeg";
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(contentType)).cacheControl(CacheControl.noCache().mustRevalidate()).header("X-Content-Type-Options", "nosniff").body(new FileSystemResource(file));
    }

    @PostMapping(path = "/profile/banner", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public ResponseEntity<UserResponse> uploadProfileBanner(
            @RequestPart("file") MultipartFile file,
            @RequestPart(value = "sourceFile", required = false) MultipartFile sourceFile) {
        User user = userService.getPrincipal();
        StoredImage stored = profileImageStorageService.store(file, 5L * 1024 * 1024, "profile banner", "5 MB");
        StoredImage original;
        try {
            original = sourceFile != null && !sourceFile.isEmpty()
                    ? profileImageStorageService.store(sourceFile, 5L * 1024 * 1024, "profile banner", "5 MB") : null;
        } catch (RuntimeException exception) {
            profileImageStorageService.deleteOnRollback(stored.storedName());
            throw exception;
        }
        String previousPath = user.getProfileBannerPath();
        String previousSourcePath = user.getProfileBannerSourcePath();
        try {
            user.setProfileBannerPath(stored.storedName());
            user.setProfileBannerSourcePath(original == null ? null : original.storedName());
            user.setUpdatedAt(Instant.now());
            userRepository.save(user);
            profileImageStorageService.deleteAfterCommit(previousPath);
            profileImageStorageService.deleteAfterCommit(previousSourcePath);
            profileImageStorageService.deleteOnRollback(stored.storedName());
            if (original != null) profileImageStorageService.deleteOnRollback(original.storedName());
            return ResponseEntity.ok(userService.getCurrentUserProfile());
        } catch (RuntimeException exception) {
            profileImageStorageService.deleteOnRollback(stored.storedName());
            if (original != null) profileImageStorageService.deleteOnRollback(original.storedName());
            throw exception;
        }
    }

    @DeleteMapping("/profile/banner")
    @Transactional
    public ResponseEntity<Void> removeProfileBanner() {
        User user = userService.getPrincipal();
        String previousPath = user.getProfileBannerPath();
        String previousSourcePath = user.getProfileBannerSourcePath();
        user.setProfileBannerPath(null);
        user.setProfileBannerSourcePath(null);
        user.setUpdatedAt(Instant.now());
        userRepository.save(user);
        profileImageStorageService.deleteAfterCommit(previousPath);
        profileImageStorageService.deleteAfterCommit(previousSourcePath);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/terms/accept")
    public ResponseEntity<Void> acceptTermsAndConditions() {

        userService.acceptTermsAndConditions();

        return ResponseEntity.ok().build();
    }

    @GetMapping("/faculties")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<FacultyResponse>> getFaculties() {

        return ResponseEntity.ok(
                userService.getAllFaculties()
        );
    }

    @PostMapping("/faculties")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<FacultyResponse> createFaculty(
            @Valid @RequestBody AdminFacultyRequest request) {

        User user =
                userService.createFacultyByAdmin(request);

        FacultyResponse response =
                FacultyResponse.builder()
                        .id(user.getId())
                        .fullName(user.getFullName())
                        .email(user.getEmail())
                        .countryCode(user.getCountryCode())
                        .phoneNumber(user.getPhoneNumber())
                        .accountEnabled(user.isAccountEnabled())
                        .accountLocked(user.isAccountLocked())
                        .emailVerified(user.isEmailVerified())
                        .build();

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(response);
    }

    @PutMapping("/faculties/{facultyId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UserResponse> updateFaculty(
            @PathVariable Long facultyId,
            @Valid @RequestBody UpdateFacultyRequest request) {

        return ResponseEntity.ok(
                userService.updateFacultyByAdmin(
                        facultyId,
                        request
                )
        );
    }

    @PutMapping("/faculties/{facultyId}/disable")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> disableFaculty(
            @PathVariable Long facultyId) {

        userService.disableFaculty(facultyId);

        return ResponseEntity.ok().build();
    }

    @PutMapping("/faculties/{facultyId}/enable")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> enableFaculty(
            @PathVariable Long facultyId) {

        userService.enableFaculty(facultyId);

        return ResponseEntity.ok().build();
    }

    @PutMapping("/faculties/{facultyId}/lock")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> lockFaculty(
            @PathVariable Long facultyId) {

        userService.lockFaculty(facultyId);

        return ResponseEntity.ok().build();
    }

    @PutMapping("/faculties/{facultyId}/unlock")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> unlockFaculty(
            @PathVariable Long facultyId) {

        userService.unlockFaculty(facultyId);

        return ResponseEntity.ok().build();
    }

    @DeleteMapping("/faculties/{facultyId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteFaculty(
            @PathVariable Long facultyId) {

        userService.deleteFaculty(facultyId);

        return ResponseEntity.noContent().build();
    }

    @GetMapping("/students")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<StudentResponse>> getStudents() {

        return ResponseEntity.ok(
                userService.getAllStudents()
        );
    }

    @PostMapping("/students")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<StudentResponse> createStudent(
            @Valid @RequestBody AdminStudentRequest request) {

        User user =
                userService.createStudentByAdmin(request);

        StudentResponse response =
                StudentResponse.builder()
                        .id(user.getId())
                        .fullName(user.getFullName())
                        .email(user.getEmail())
                        .countryCode(user.getCountryCode())
                        .phoneNumber(user.getPhoneNumber())
                        .accountEnabled(user.isAccountEnabled())
                        .accountLocked(user.isAccountLocked())
                        .emailVerified(user.isEmailVerified())
                        .build();

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(response);
    }

    @PutMapping("/students/{studentId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UserResponse> updateStudent(
            @PathVariable Long studentId,
            @Valid @RequestBody UpdateStudentRequest request) {

        return ResponseEntity.ok(
                userService.updateStudentByAdmin(
                        studentId,
                        request
                )
        );
    }

    @PutMapping("/students/{studentId}/disable")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> disableStudent(
            @PathVariable Long studentId) {

        userService.disableStudent(studentId);

        return ResponseEntity.ok().build();
    }


    @PutMapping("/students/{studentId}/enable")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> enableStudent(
            @PathVariable Long studentId) {

        userService.enableStudent(studentId);

        return ResponseEntity.ok().build();
    }

    @PutMapping("/students/{studentId}/lock")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> lockStudent(
            @PathVariable Long studentId) {

        userService.lockStudent(studentId);

        return ResponseEntity.ok().build();
    }


    @PutMapping("/students/{studentId}/unlock")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> unlockStudent(
            @PathVariable Long studentId) {

        userService.unlockStudent(studentId);

        return ResponseEntity.ok().build();
    }

    @DeleteMapping("/students/{studentId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteStudent(
            @PathVariable Long studentId
    ) {
        userService.deleteStudent(studentId);
        return ResponseEntity.noContent().build();
    }
}
